//! Bloqueio suave nas sessões do cronômetro e nos contratos (Fase 13, itens 9 e 12): a tela da intenção cobre a fonte, e
//! "deixar passar" continua a um clique. Nos sites, quem cobre é a extensão.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::{
    intention::{message, rule_for, Choice, SNOOZE_MS},
    matcher::{classify, is_fixed, listed_domain, Front},
    model::{FocusPhase, SyncData, CONTRACT},
};

/// Num contrato, que pode durar o dia, "deixar passar" libera a fonte só por um tempo.
const CONTRACT_PASS_MS: u64 = 15 * 60_000;

/// Até quando "deixar passar" libera a fonte.
pub fn pass_until(phase: &str, ends_at: u64, now: u64) -> u64 {
    if phase == CONTRACT {
        ends_at.min(now + CONTRACT_PASS_MS)
    } else {
        ends_at
    }
}

/// Fontes liberadas, e até quando. Só na memória: reabrir o Guardião volta a perguntar.
#[derive(Debug, Default)]
pub struct Allowed(HashMap<String, u64>);

impl Allowed {
    pub fn has(&self, place: &str, now: u64) -> bool {
        self.0.get(&place.to_lowercase()).is_some_and(|&until| now < until)
    }

    /// "Deixar passar" vale até `pass_until`; sem resposta, só um pouco.
    pub fn after(&mut self, place: &str, choice: Choice, pass_until: u64, now: u64) {
        self.0.retain(|_, until| *until > now);
        let until = match choice {
            Choice::Back => return,
            Choice::Pass => pass_until,
            Choice::Snooze | Choice::Dismiss => now + SNOOZE_MS,
        };
        self.0.insert(place.to_lowercase(), until);
    }
}

/// O que a extensão põe no lugar do site.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteBlock {
    pub place: String,
    /// `None`: o site só está na lista da Pausa Limpa.
    pub category: Option<String>,
    pub phase: String,
    pub ends_at: u64,
    pub message: String,
}

/// A escolha feita na página da extensão. Traz tudo, então vale mesmo se o Guardião reabriu no meio.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteChoice {
    pub place: String,
    #[serde(default)]
    pub category: Option<String>,
    pub phase: String,
    pub ends_at: u64,
    pub choice: Choice,
}

/// A frase da tela: a da regra da pessoa, a tarefa em foco ou, na pausa, um descanso sem tela.
pub fn reminder(sync: &SyncData, phase: &FocusPhase, category: Option<&str>) -> String {
    if phase.is_break() {
        return "Descansar a vista: levante, beba água, olhe para longe".into();
    }
    category
        .and_then(|category| rule_for(sync, category))
        .map(message)
        .or_else(|| phase.task_name.clone())
        .unwrap_or_else(|| {
            let rest = if phase.phase == CONTRACT {
                "Cumprir o contrato que você fez"
            } else {
                "Terminar a sessão de foco"
            };
            rest.into()
        })
}

/// A fonte que o domínio representa nesta sessão: `(categoria, domínio da lista)`.
pub fn source_of(sync: &SyncData, exe: &str, host: &str, in_break: bool) -> Option<(Option<String>, String)> {
    let front = Front { exe, title: "", host: Some(host) };
    if let Some(found) = classify(sync, &front) {
        return Some((Some(found.category), found.place));
    }
    in_break.then(|| listed_domain(sync, &front, &sync.break_domains)).flatten().map(|place| (None, place))
}

pub fn site_block(sync: &SyncData, allowed: &Allowed, exe: &str, host: &str, now: u64) -> Option<SiteBlock> {
    let in_break = sync.soft_phase(now).is_some_and(FocusPhase::is_break);
    let (category, place) = source_of(sync, exe, host, in_break)?;
    let fixed = is_fixed(sync, &Front { exe, title: "", host: Some(host) });
    let phase = sync.cover_phase(now, category.as_deref(), fixed)?;
    if allowed.has(&place, now) {
        return None;
    }
    let message = reminder(sync, &phase, category.as_deref());
    Some(SiteBlock { place, category, phase: phase.phase, ends_at: phase.ends_at, message })
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::{
        intention::tests::rule,
        model::{Category, Pattern, SoftBlock},
    };

    pub fn session(phase: &str, ends_at: u64) -> SyncData {
        let source = |match_type: &str, pattern: &str| Pattern {
            match_type: match_type.into(),
            pattern: pattern.into(),
        };
        SyncData {
            active: true,
            focus: Some(FocusPhase { phase: phase.into(), ends_at, task_name: Some("Capítulo 3".into()) }),
            soft_block: SoftBlock { focus: true, breaks: true },
            break_domains: vec!["youtube.com".into()],
            categories: vec![Category {
                id: "social".into(),
                enabled: true,
                sources: vec![source("domain", "x.com"), source("app", "rede.exe")],
                daily_quota_minutes: None,
            }],
            ..Default::default()
        }
    }

    fn block(sync: &SyncData, host: &str, now: u64) -> Option<SiteBlock> {
        site_block(sync, &Allowed::default(), "chrome.exe", host, now)
    }

    #[test]
    fn no_foco_cobre_as_fontes_e_na_pausa_tambem_a_lista_da_pausa() {
        let focus = session("focus", 1_000);
        let found = block(&focus, "m.x.com", 0).unwrap();
        assert_eq!((found.place.as_str(), found.message.as_str()), ("x.com", "Capítulo 3"));
        assert_eq!(block(&focus, "youtube.com", 0), None);
        assert_eq!(block(&focus, "x.com", 1_000), None);

        let rest = session("break", 1_000);
        let found = block(&rest, "music.youtube.com", 0).unwrap();
        assert_eq!((found.category, found.place.as_str()), (None, "youtube.com"));
        assert_eq!(block(&rest, "estudo.com", 0), None);
    }

    #[test]
    fn respeita_os_interruptores_e_a_whitelist() {
        let mut focus = session("focus", 1_000);
        focus.soft_block.focus = false;
        assert_eq!(block(&focus, "x.com", 0), None);
        let mut rest = session("break", 1_000);
        rest.ignored = vec![Pattern { match_type: "domain".into(), pattern: "youtube.com".into() }];
        assert_eq!(block(&rest, "youtube.com", 0), None);
    }

    #[test]
    fn o_contrato_cobre_so_as_categorias_dele_e_nunca_a_lista_fixa() {
        let mut sync = session("focus", 0);
        sync.contract = Some(crate::contract::tests::contract(100, 1_000_000_000));
        assert_eq!(block(&sync, "x.com", 99), None);
        let found = block(&sync, "x.com", 100).unwrap();
        assert_eq!(
            (found.phase.as_str(), found.message.as_str()),
            (CONTRACT, "Cumprir o contrato que você fez")
        );
        assert_eq!(pass_until(&found.phase, found.ends_at, 100), 100 + CONTRACT_PASS_MS);

        sync.fixed_allowlist = vec![Pattern { match_type: "domain".into(), pattern: "chamada.x.com".into() }];
        assert_eq!(block(&sync, "chamada.x.com", 100), None);
        assert!(block(&sync, "x.com", 100).is_some());

        sync.contract.as_mut().unwrap().categories = vec!["news".into()];
        assert_eq!(block(&sync, "x.com", 100), None);
        // fora das categorias do contrato, a sessão do cronômetro continua valendo
        sync.focus.as_mut().unwrap().ends_at = 1_000;
        assert_eq!(block(&sync, "x.com", 100).unwrap().phase, "focus");
    }

    #[test]
    fn a_frase_da_regra_vence_a_tarefa() {
        let mut sync = session("focus", 1_000);
        sync.rules = vec![rule("r", Some("social"), "show-intention")];
        assert_eq!(block(&sync, "x.com", 0).unwrap().message, "Ler 1 página");
    }

    #[test]
    fn deixar_passar_vale_ate_o_fim_e_cinco_minutos_so_isso() {
        let mut allowed = Allowed::default();
        allowed.after("X.com", Choice::Back, 1_000_000, 0);
        assert!(!allowed.has("x.com", 1));
        allowed.after("X.com", Choice::Pass, 1_000_000, 0);
        assert!(allowed.has("x.com", 999_999) && !allowed.has("x.com", 1_000_000));
        allowed.after("x.com", Choice::Snooze, 1_000_000, 0);
        assert!(allowed.has("x.com", SNOOZE_MS - 1) && !allowed.has("x.com", SNOOZE_MS));
        assert!(!allowed.has("outro.com", 0));
    }
}
