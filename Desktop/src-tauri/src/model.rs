//! O contrato com o backend: `GET /monitoring/:userId/guardian/sync` e `POST /monitoring/:userId/signals`.

use serde::{Deserialize, Serialize};

use crate::intention::Choice;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pattern {
    #[serde(default)]
    pub match_type: String,
    pub pattern: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub enabled: bool,
    #[serde(default)]
    pub sources: Vec<Pattern>,
    #[serde(default)]
    pub daily_quota_minutes: Option<f64>,
}

/// As regras ainda não agem no computador (Fatia 4), mas já ficam guardadas aqui.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    pub id: String,
    pub name: String,
    pub trigger: serde_json::Value,
    pub action: serde_json::Value,
    #[serde(default)]
    pub cooldown_minutes: f64,
}

/// Um período em que o Guardião pode intervir, em ms desde 1970.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Window {
    pub starts_at: u64,
    pub ends_at: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncData {
    pub active: bool,
    /// `None`: a qualquer hora.
    #[serde(default)]
    pub active_windows: Option<Vec<Window>>,
    #[serde(default)]
    pub share_details: bool,
    #[serde(default)]
    pub categories: Vec<Category>,
    #[serde(default)]
    pub ignored: Vec<Pattern>,
    #[serde(default)]
    pub rules: Vec<Rule>,
}

impl SyncData {
    /// Fora do trabalho e da rotina, o tempo conta, mas nada aparece.
    pub fn may_intervene(&self, now_ms: u64) -> bool {
        let Some(windows) = &self.active_windows else { return true };
        windows.iter().any(|w| (w.starts_at..w.ends_at).contains(&now_ms))
    }
}

/// O título da janela não existe aqui de propósito: ele nunca sai do computador.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Signal {
    pub source: String,
    pub dopamine_category: String,
    pub duration_seconds: u64,
    pub occurred_at: String,
    pub client_event_id: String,
    pub continuation: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_or_site: Option<String>,
    /// Sem o fuso, uma visita à noite cairia no dia seguinte.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tz_offset_minutes: Option<i32>,
}

/// O que a pessoa escolheu na tela da intenção.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Decision {
    pub client_event_id: String,
    pub rule_id: String,
    pub choice: Choice,
    pub occurred_at: String,
}

/// O que espera na fila de envio.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Outgoing {
    Signal(Signal),
    Decision(Decision),
}

impl Outgoing {
    pub fn id(&self) -> &str {
        match self {
            Self::Signal(signal) => &signal.client_event_id,
            Self::Decision(decision) => &decision.client_event_id,
        }
    }

    pub fn path(&self) -> &'static str {
        match self {
            Self::Signal(_) => "signals",
            Self::Decision(_) => "guardian/interventions",
        }
    }
}
