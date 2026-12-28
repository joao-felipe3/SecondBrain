//! Quando mostrar a tela da intenção, e o que cada saída significa (Fase 13, item 7).

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::{
    bridge::Browser,
    lock::Offer,
    model::{AppAction, FocusPhase, Rule, SyncData},
};

pub const SNOOZE_MS: u64 = 5 * 60_000;
/// Sem resposta, a tela sai sozinha: ela lembra, não prende.
pub const TIMEOUT_MS: u64 = 2 * 60_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Choice {
    /// Voltar para a tarefa.
    Back,
    /// 5 minutos e volto.
    Snooze,
    /// Deixar passar.
    Pass,
    /// Fechou a tela ou não respondeu.
    Dismiss,
}

#[derive(Debug, Clone)]
pub struct Prompt {
    /// `None`: é o bloqueio suave de `phase`.
    pub rule: Option<Rule>,
    pub phase: Option<FocusPhase>,
    pub message: String,
    pub category: String,
    pub place: String,
    pub opened_ms: u64,
    /// A janela que estava na frente.
    pub window: isize,
    pub browser: Option<Browser>,
    pub host: Option<String>,
    pub exe: String,
    /// Só na trava das fontes.
    pub offer: Option<Offer>,
    /// Bloqueio duro (trava, contrato ou nível 2 da escalada): não há "deixar passar".
    pub hard: bool,
    /// Ação no app quando o bloqueio é duro e a pessoa volta para a tarefa.
    pub app_action: AppAction,
}

#[derive(Debug, Serialize)]
pub struct PromptView {
    pub offer: Option<Offer>,
    pub message: String,
    pub category: String,
    pub place: String,
    /// `focus`, `break`, `contract`, `lock` ou `escalation-*` quando a tela cobre a fonte.
    pub phase: Option<String>,
    /// `true`: sem bypass imediato (apenas voltar para a tarefa, passe ou emergência).
    pub hard: bool,
}

/// Até quando cada regra fica quieta. Vai para o disco: reabrir o Guardião não reinicia o intervalo.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Quiet(HashMap<String, u64>);

impl Quiet {
    pub fn allows(&self, rule: &Rule, now: u64) -> bool {
        self.0.get(&rule.id).is_none_or(|&until| now >= until)
    }

    pub fn after(&mut self, rule: &Rule, choice: Choice, now: u64) {
        let wait = match choice {
            Choice::Snooze => SNOOZE_MS,
            _ => (rule.cooldown_minutes.max(0.0) * 60_000.0) as u64,
        };
        self.0.retain(|_, until| *until > now);
        self.0.insert(rule.id.clone(), now + wait);
    }
}

/// A regra que vale para a categoria aberta: a escrita para ela vence a que serve para qualquer uma.
pub fn rule_for<'a>(sync: &'a SyncData, category: &str) -> Option<&'a Rule> {
    let field = |value: &'a serde_json::Value, key: &str| value.get(key).and_then(|v| v.as_str());
    let mut general = None;
    for rule in &sync.rules {
        let shows = matches!(field(&rule.action, "type"), Some("show-intention" | "soft-block"));
        if !shows || field(&rule.trigger, "type") != Some("dopamine-source") {
            continue;
        }
        match field(&rule.trigger, "category") {
            Some(own) if own == category => return Some(rule),
            Some(_) => {}
            None => general = general.or(Some(rule)),
        }
    }
    general
}

pub fn message(rule: &Rule) -> String {
    rule.action.get("message").and_then(|v| v.as_str()).unwrap_or(&rule.name).to_string()
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use serde_json::json;

    pub fn rule(id: &str, category: Option<&str>, action: &str) -> Rule {
        Rule {
            id: id.into(),
            name: "Regra".into(),
            trigger: json!({ "type": "dopamine-source", "category": category }),
            action: json!({ "type": action, "message": "Ler 1 página" }),
            cooldown_minutes: 60.0,
        }
    }

    #[test]
    fn a_regra_da_categoria_vence_a_geral() {
        let mut quota = rule("cota", None, "show-intention");
        quota.trigger = json!({ "type": "dopamine-quota" });
        let sync = SyncData {
            rules: vec![
                quota,
                rule("lembrete", None, "gentle-nudge"),
                rule("geral", None, "soft-block"),
                rule("jogos", Some("games"), "show-intention"),
            ],
            ..Default::default()
        };
        assert_eq!(rule_for(&sync, "games").unwrap().id, "jogos");
        assert_eq!(rule_for(&sync, "social").unwrap().id, "geral");
        assert!(rule_for(&SyncData::default(), "games").is_none());
    }

    #[test]
    fn cinco_minutos_volta_antes_do_intervalo_da_regra() {
        let (mut quiet, r) = (Quiet::default(), rule("r", None, "show-intention"));
        assert!(quiet.allows(&r, 0));
        quiet.after(&r, Choice::Snooze, 0);
        assert!(!quiet.allows(&r, SNOOZE_MS - 1) && quiet.allows(&r, SNOOZE_MS));
        quiet.after(&r, Choice::Pass, 0);
        assert!(!quiet.allows(&r, SNOOZE_MS) && quiet.allows(&r, 3_600_000));
    }
}
