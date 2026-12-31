//! O contrato com o backend: o que vem em `GET /monitoring/:userId/guardian/sync` e o que espera na fila de envio.

use std::collections::HashMap;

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

/// A sessão do cronômetro que está rodando no app.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusPhase {
    /// `focus` ou `break`.
    pub phase: String,
    pub ends_at: u64,
    #[serde(default)]
    pub task_name: Option<String>,
}

impl FocusPhase {
    pub fn is_break(&self) -> bool {
        self.phase == "break"
    }
}

/// Como agir com um programa da lista no bloqueio duro (Fase 13, item 13; ADR-019).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AppAction {
    #[default]
    Minimize,
    /// Envia `WM_CLOSE` (pedido normal de fechamento); nunca mata o processo à força.
    Close,
}

/// Um contrato de foco que a pessoa fez: vale agora ou é o próximo.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Contract {
    pub id: String,
    pub starts_at: u64,
    pub ends_at: u64,
    pub categories: Vec<String>,
    #[serde(default)]
    pub app_action: AppAction,
}

/// Escalada no dia vinda do backend (Fase 13, item 15).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EscalationSync {
    pub enabled: bool,
    pub app_action: AppAction,
    pub day: String,
    pub hits: HashMap<String, u32>,
    pub released_today: bool,
}

impl Contract {
    pub fn holds(&self, now_ms: u64) -> bool {
        (self.starts_at..self.ends_at).contains(&now_ms)
    }
}

/// A trava das fontes das recompensas (extensão da Fase 6), com os passes que as abrem.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SourceLock {
    /// De ontem a amanhã, para seguir sem rede.
    pub windows: Vec<Window>,
    pub sources: Vec<LockedSource>,
    /// Canais de estudo cadastrados: sempre livres durante uma trava por canal.
    #[serde(default)]
    pub study_channels: Vec<String>,
    pub passes: Vec<Pass>,
    /// O passe grátis de hoje ainda não foi usado.
    pub free_available: bool,
    /// A tarefa em andamento no app, para a tela lembrar dela fora do cronômetro.
    pub task: Option<String>,
}

/// Uma fonte trancada e a recompensa que a abre.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockedSource {
    #[serde(flatten)]
    pub source: Pattern,
    pub reward_id: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pass {
    pub id: String,
    pub name: String,
    pub sources: Vec<Pattern>,
    pub remaining_ms: u64,
    /// `None`: guardado, ou parado pelo foco.
    #[serde(default)]
    pub running_until: Option<u64>,
}

/// A `phase` de uma fonte coberta por um contrato, e não pelo cronômetro.
pub const CONTRACT: &str = "contract";

/// A `phase` de uma fonte coberta porque o horário está reservado (Fase 20, Item 26).
pub const PROTECTED: &str = "protected";
/// Sem o fim da janela, cada sincronização renova a cobertura por este tempo.
const UNKNOWN_END_MS: u64 = 15 * 60_000;

/// Tempo Protegido: quando ele vale, sem nome nem motivo.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProtectedWindowSync {
    pub active: bool,
    pub until_ms: Option<u64>,
    pub silence_distractions: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct SoftBlock {
    pub focus: bool,
    pub breaks: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncData {
    pub active: bool,
    /// `None`: a qualquer hora.
    #[serde(default)]
    pub active_windows: Option<Vec<Window>>,
    #[serde(default)]
    pub focus: Option<FocusPhase>,
    #[serde(default)]
    pub soft_block: SoftBlock,
    #[serde(default)]
    pub escalation: EscalationSync,
    #[serde(default)]
    pub contract: Option<Contract>,
    /// A trava das fontes e os passes, ou `None` sem trava nestes dias.
    #[serde(default)]
    pub lock: Option<SourceLock>,
    /// Janela opaca de tempo protegido: cobre as distrações, sem nome nem motivo.
    #[serde(default)]
    pub protected_window: Option<ProtectedWindowSync>,
    /// O que um contrato nunca cobre.
    #[serde(default)]
    pub fixed_allowlist: Vec<Pattern>,
    /// Segundos de hoje por categoria.
    #[serde(default)]
    pub usage: HashMap<String, u64>,
    /// Sites da Pausa Limpa, cobertos só nas pausas.
    #[serde(default)]
    pub break_domains: Vec<String>,
    #[serde(default)]
    pub share_details: bool,
    #[serde(default)]
    pub categories: Vec<Category>,
    #[serde(default)]
    pub ignored: Vec<Pattern>,
    #[serde(default)]
    pub rules: Vec<Rule>,
    /// O que a pessoa vinculou às tarefas; vazio com a fonte desligada no app.
    #[serde(default)]
    pub work_links: Vec<WorkLink>,
    /// Arquivos em que ele conta palavras; vazio com a fonte desligada no app.
    #[serde(default)]
    pub documents: Vec<Document>,
}

impl SyncData {
    /// Tempo Protegido ativo (Fase 20, Item 26): cobre as distrações até ele acabar, sem dizer o motivo.
    pub fn protected_phase(&self, now_ms: u64) -> Option<FocusPhase> {
        let window = self.protected_window.as_ref().filter(|w| w.active && w.silence_distractions)?;
        let ends_at = window.until_ms.unwrap_or(now_ms + UNKNOWN_END_MS);
        (now_ms < ends_at).then(|| FocusPhase { phase: PROTECTED.into(), ends_at, task_name: None })
    }

    /// A sessão em que o bloqueio suave vale agora. Ela foi pedida pela pessoa, então não depende do horário.
    pub fn soft_phase(&self, now_ms: u64) -> Option<&FocusPhase> {
        let phase = self.focus.as_ref().filter(|phase| now_ms < phase.ends_at)?;
        let on = if phase.is_break() { self.soft_block.breaks } else { self.soft_block.focus };
        on.then_some(phase)
    }

    pub fn contract_at(&self, now_ms: u64) -> Option<&Contract> {
        self.contract.as_ref().filter(|contract| contract.holds(now_ms))
    }

    /// O que cobre uma fonte desta categoria agora: o contrato e, fora dele, a sessão do cronômetro.
    pub fn cover_phase(&self, now_ms: u64, category: Option<&str>, is_fixed: bool) -> Option<FocusPhase> {
        let session = self.soft_phase(now_ms);
        let held =
            |contract: &&Contract| category.is_some_and(|c| contract.categories.iter().any(|x| x == c));
        match self.contract_at(now_ms).filter(held) {
            Some(contract) if !is_fixed => Some(FocusPhase {
                phase: CONTRACT.into(),
                ends_at: contract.ends_at,
                task_name: session.filter(|s| !s.is_break()).and_then(|s| s.task_name.clone()),
            }),
            _ => session.cloned(),
        }
    }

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
    /// Sem regra: foi o bloqueio suave de uma sessão, e `phase` diz qual.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rule_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub phase: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    pub choice: Choice,
    pub occurred_at: String,
}

/// Uma quebra de contrato, só para registro, ou a emergência, que já valeu aqui.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContractEvent {
    pub client_event_id: String,
    pub contract_id: String,
    pub kind: String,
    pub occurred_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// Onde o trabalho de uma tarefa acontece: `app`, `folder` ou `site`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkLink {
    pub kind: String,
    pub value: String,
    pub task_id: String,
}

/// Um arquivo vinculado a uma tarefa.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub path: String,
    pub task_id: String,
}

/// Palavras novas num arquivo vinculado. O nome do arquivo não existe aqui de propósito.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Writing {
    pub client_event_id: String,
    pub task_id: String,
    pub started_at: String,
    pub ended_at: String,
    pub new_words: u64,
}

/// Um período de trabalho numa tarefa. O que estava na frente não existe aqui de propósito.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkSpan {
    pub client_event_id: String,
    pub task_id: String,
    pub started_at: String,
    pub ended_at: String,
    pub active_seconds: u64,
}

/// Aviso de cota que volta na resposta de um sinal.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Notice {
    pub title: String,
    pub message: String,
    pub category: String,
    pub used_minutes: u64,
    pub quota_minutes: f64,
}

/// A emergência da escalada no dia, que já valeu aqui. O campo `tz_offset_minutes` obrigatório também diferencia da `LockRelease`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EscalationRelease {
    pub client_event_id: String,
    pub occurred_at: String,
    pub tz_offset_minutes: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// A emergência da trava, que já valeu aqui. O backend registra a hora em que foi apertada.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockRelease {
    pub client_event_id: String,
    pub occurred_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// O que espera na fila de envio.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Outgoing {
    Signal(Signal),
    Decision(Decision),
    Contract(ContractEvent),
    Work(WorkSpan),
    Writing(Writing),
    EscalationRelease(EscalationRelease),
    /// Por último: a fila é lida do disco pelo formato, e este é o que pede menos campos.
    Release(LockRelease),
}

impl Outgoing {
    pub fn id(&self) -> &str {
        match self {
            Self::Signal(signal) => &signal.client_event_id,
            Self::Decision(decision) => &decision.client_event_id,
            Self::Contract(event) => &event.client_event_id,
            Self::Work(span) => &span.client_event_id,
            Self::Writing(writing) => &writing.client_event_id,
            Self::EscalationRelease(release) => &release.client_event_id,
            Self::Release(release) => &release.client_event_id,
        }
    }

    /// O caminho no backend. O usuário já foi validado e pode entrar na URL.
    pub fn path(&self, user: &str) -> String {
        match self {
            Self::Signal(_) => format!("monitoring/{user}/signals"),
            Self::Decision(_) => format!("monitoring/{user}/guardian/interventions"),
            Self::Contract(_) => format!("monitoring/{user}/guardian/contract-events"),
            Self::Work(_) => format!("progress/guardian/sessions?userId={user}"),
            Self::Writing(_) => format!("progress/guardian/writing?userId={user}"),
            Self::EscalationRelease(_) => format!("monitoring/{user}/guardian/escalation/emergency"),
            Self::Release(_) => format!("monitoring/{user}/guardian/lock/emergency"),
        }
    }
}
