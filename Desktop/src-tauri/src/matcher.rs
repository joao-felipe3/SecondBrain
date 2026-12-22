//! Compara a janela ativa com as fontes de dopamina e com a whitelist.

use crate::model::{Pattern, SyncData};

/// `chrome` e `chrome.exe` valem o mesmo.
fn same_app(exe: &str, pattern: &str) -> bool {
    let bare = |s: &str| s.strip_suffix(".exe").unwrap_or(s).to_string();
    bare(exe) == bare(pattern)
}

/// Palavra inteira: "gta" não pode casar com "vegtables".
fn has_words(text: &str, words: &str) -> bool {
    text.match_indices(words).any(|(at, found)| {
        let before = text[..at].chars().next_back();
        let after = text[at + found.len()..].chars().next();
        !before.is_some_and(char::is_alphanumeric) && !after.is_some_and(char::is_alphanumeric)
    })
}

fn is_ignored(rule: &Pattern, exe: &str, title: &str) -> bool {
    let pattern = rule.pattern.trim().to_lowercase();
    if pattern.is_empty() {
        return false;
    }
    match rule.match_type.as_str() {
        // domínio é com a extensão do navegador (Fatia 3)
        "domain" => false,
        "app" => same_app(exe, &pattern),
        _ => title.contains(&pattern) || exe.contains(&pattern),
    }
}

/// Devolve o id da categoria da janela ativa, ou `None` se ela não for uma fonte.
pub fn classify(sync: &SyncData, exe: &str, title: &str) -> Option<String> {
    let exe = exe.to_lowercase();
    let title = title.to_lowercase();
    if sync.ignored.iter().any(|rule| is_ignored(rule, &exe, &title)) {
        return None;
    }
    sync.categories
        .iter()
        .filter(|category| category.enabled)
        .find(|category| {
            category.sources.iter().any(|source| {
                let pattern = source.pattern.trim().to_lowercase();
                !pattern.is_empty()
                    && match source.match_type.as_str() {
                        "app" => same_app(&exe, &pattern),
                        "title" => has_words(&title, &pattern),
                        _ => false,
                    }
            })
        })
        .map(|category| category.id.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Category;

    fn pattern(match_type: &str, text: &str) -> Pattern {
        Pattern { match_type: match_type.into(), pattern: text.into() }
    }

    fn sync() -> SyncData {
        let category = |id: &str, enabled, sources| Category {
            id: id.into(),
            enabled,
            sources,
            daily_quota_minutes: None,
        };
        SyncData {
            active: true,
            categories: vec![
                category("games", true, vec![pattern("app", "steam.exe"), pattern("title", "gta")]),
                category("social", true, vec![pattern("domain", "x.com")]),
                category("news", false, vec![pattern("app", "jornal.exe")]),
            ],
            ..Default::default()
        }
    }

    #[test]
    fn app_compara_o_nome_inteiro_sem_ligar_para_maiusculas() {
        assert_eq!(classify(&sync(), "Steam.exe", "").as_deref(), Some("games"));
        assert_eq!(classify(&sync(), "steamwebhelper.exe", ""), None);
    }

    #[test]
    fn titulo_so_casa_palavra_inteira() {
        assert_eq!(classify(&sync(), "a.exe", "Jogando GTA - vídeo").as_deref(), Some("games"));
        assert_eq!(classify(&sync(), "a.exe", "vegtables"), None);
        assert_eq!(classify(&sync(), "a.exe", "égtaé"), None);
    }

    #[test]
    fn dominio_fica_para_a_extensao_e_categoria_desligada_nao_conta() {
        assert_eq!(classify(&sync(), "chrome.exe", "x.com"), None);
        assert_eq!(classify(&sync(), "jornal.exe", ""), None);
    }

    #[test]
    fn whitelist_vence_a_fonte() {
        let mut data = sync();
        data.ignored = vec![pattern("app", "steam")];
        assert_eq!(classify(&data, "steam.exe", ""), None);
        data.ignored = vec![pattern("keyword", "aula")];
        assert_eq!(classify(&data, "a.exe", "Aula sobre GTA"), None);
        data.ignored = vec![pattern("keyword", " ")];
        assert!(classify(&data, "steam.exe", "").is_some());
    }
}
