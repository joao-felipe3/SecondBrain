//! Compara a janela ativa com as fontes de dopamina e com a whitelist.

use crate::model::{Pattern, SyncData};

/// `chrome` e `chrome.exe` valem o mesmo.
pub fn same_app(exe: &str, pattern: &str) -> bool {
    let bare = |s: &str| s.strip_suffix(".exe").unwrap_or(s).to_string();
    bare(exe) == bare(pattern)
}

/// Palavra inteira: "gta" não pode casar com "vegtables".
pub fn has_words(text: &str, words: &str) -> bool {
    text.match_indices(words).any(|(at, found)| {
        let before = text[..at].chars().next_back();
        let after = text[at + found.len()..].chars().next();
        !before.is_some_and(char::is_alphanumeric) && !after.is_some_and(char::is_alphanumeric)
    })
}

/// `x.com` vale para `m.x.com`, mas não para `netflix.com`.
pub fn same_domain(host: &str, pattern: &str) -> bool {
    host.strip_suffix(pattern).is_some_and(|rest| rest.is_empty() || rest.ends_with('.'))
}

/// O que está na frente agora. `host` só existe quando é um navegador com a extensão.
#[derive(Debug, Default)]
pub struct Front<'a> {
    pub exe: &'a str,
    pub title: &'a str,
    pub host: Option<&'a str>,
    pub youtube_channel_id: Option<&'a str>,
    pub youtube_handle: Option<&'a str>,
    pub youtube_surface: Option<&'a str>,
}

/// Fonte encontrada: a categoria e o app ou domínio, nunca o título.
#[derive(Debug, Clone, PartialEq)]
pub struct Match {
    pub category: String,
    pub place: String,
}

fn is_ignored(rule: &Pattern, exe: &str, title: &str, host: &str) -> bool {
    let pattern = rule.pattern.trim().to_lowercase();
    if pattern.is_empty() {
        return false;
    }
    match rule.match_type.as_str() {
        "domain" => same_domain(host, &pattern),
        "app" => same_app(exe, &pattern),
        _ => [title, exe, host].iter().any(|text| text.contains(&pattern)),
    }
}

fn is_whitelisted(sync: &SyncData, exe: &str, title: &str, host: &str) -> bool {
    sync.ignored.iter().any(|rule| is_ignored(rule, exe, title, host))
}

/// Ferramenta do sistema, chamada ou trabalho essencial: um contrato nunca cobre.
pub fn is_fixed(sync: &SyncData, front: &Front) -> bool {
    let host = front.host.unwrap_or_default().to_lowercase();
    let (exe, title) = (front.exe.to_lowercase(), front.title.to_lowercase());
    sync.fixed_allowlist.iter().any(|rule| is_ignored(rule, &exe, &title, &host))
}

/// O domínio de uma lista solta que casa com a aba, respeitando a whitelist.
pub fn listed_domain(sync: &SyncData, front: &Front, domains: &[String]) -> Option<String> {
    let host = front.host?.to_lowercase();
    if is_whitelisted(sync, &front.exe.to_lowercase(), &front.title.to_lowercase(), &host) {
        return None;
    }
    domains.iter().find(|domain| !domain.is_empty() && same_domain(&host, domain)).cloned()
}

/// Devolve a fonte de dopamina que está na frente, ou `None`.
pub fn classify(sync: &SyncData, front: &Front) -> Option<Match> {
    let exe = front.exe.to_lowercase();
    let title = front.title.to_lowercase();
    let host = front.host.unwrap_or_default().to_lowercase();
    if is_whitelisted(sync, &exe, &title, &host) {
        return None;
    }
    sync.categories.iter().filter(|category| category.enabled).find_map(|category| {
        category.sources.iter().find_map(|source| {
            let pattern = source.pattern.trim().to_lowercase();
            if pattern.is_empty() {
                return None;
            }
            let place = match source.match_type.as_str() {
                "app" => same_app(&exe, &pattern).then(|| front.exe.to_string()),
                "title" => has_words(&title, &pattern).then(|| front.exe.to_string()),
                // guarda o domínio da lista, e não o subdomínio visitado
                "domain" => same_domain(&host, &pattern).then_some(pattern),
                _ => None,
            }?;
            Some(Match { category: category.id.clone(), place })
        })
    })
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

    fn category(data: &SyncData, exe: &str, title: &str) -> Option<String> {
        classify(data, &Front { exe, title, host: None, ..Default::default() }).map(|m| m.category)
    }

    fn site(data: &SyncData, host: &str) -> Option<Match> {
        classify(data, &Front { exe: "chrome.exe", title: "", host: Some(host), ..Default::default() })
    }

    #[test]
    fn dominio_vale_para_subdominios_e_guarda_o_da_lista() {
        let found = site(&sync(), "M.X.com").unwrap();
        assert_eq!((found.category.as_str(), found.place.as_str()), ("social", "x.com"));
        assert_eq!(site(&sync(), "netflix.com"), None);
        assert_eq!(site(&sync(), "x.com.br"), None);
    }

    #[test]
    fn whitelist_vale_para_sites() {
        let mut data = sync();
        data.ignored = vec![pattern("domain", "pro.x.com")];
        assert_eq!(site(&data, "pro.x.com"), None);
        assert!(site(&data, "x.com").is_some());
        data.ignored = vec![pattern("domain", "empresa.com")];
        assert_eq!(category(&data, "steam.exe", "").as_deref(), Some("games"));
    }

    #[test]
    fn app_compara_o_nome_inteiro_sem_ligar_para_maiusculas() {
        assert_eq!(category(&sync(), "Steam.exe", "").as_deref(), Some("games"));
        assert_eq!(category(&sync(), "steamwebhelper.exe", ""), None);
    }

    #[test]
    fn titulo_so_casa_palavra_inteira() {
        assert_eq!(category(&sync(), "a.exe", "Jogando GTA - vídeo").as_deref(), Some("games"));
        assert_eq!(category(&sync(), "a.exe", "vegtables"), None);
        assert_eq!(category(&sync(), "a.exe", "égtaé"), None);
    }

    #[test]
    fn sem_a_extensao_o_titulo_nao_vira_dominio_e_categoria_desligada_nao_conta() {
        assert_eq!(category(&sync(), "chrome.exe", "x.com"), None);
        assert_eq!(category(&sync(), "jornal.exe", ""), None);
    }

    #[test]
    fn whitelist_vence_a_fonte() {
        let mut data = sync();
        data.ignored = vec![pattern("app", "steam")];
        assert_eq!(category(&data, "steam.exe", ""), None);
        data.ignored = vec![pattern("keyword", "aula")];
        assert_eq!(category(&data, "a.exe", "Aula sobre GTA"), None);
        data.ignored = vec![pattern("keyword", " ")];
        assert!(category(&data, "steam.exe", "").is_some());
    }
}
