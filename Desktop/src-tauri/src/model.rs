//! O contrato com o backend: `GET /monitoring/:userId/guardian/sync` e `POST /monitoring/:userId/signals`.

use serde::{Deserialize, Serialize};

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

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncData {
    pub active: bool,
    #[serde(default)]
    pub share_details: bool,
    #[serde(default)]
    pub categories: Vec<Category>,
    #[serde(default)]
    pub ignored: Vec<Pattern>,
    #[serde(default)]
    pub rules: Vec<Rule>,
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
