//! A trava das fontes (extensão da Fase 6, ADR-027): o que está trancado agora e o que um passe abriu. A ordem é
//! emergência, foco e contrato, passe e, por fim, a trava.

use serde::{Deserialize, Serialize};

use crate::{
    matcher::{is_fixed, same_app, same_domain, Front},
    model::{Pattern, SourceLock, SyncData, Window},
};

/// A `phase` de uma fonte coberta pela trava, que não tem "deixar passar".
pub const LOCK: &str = "lock";
/// Com quanto tempo de sobra o aviso do fim do passe aparece.
pub const WARN_MS: u64 = 5 * 60_000;

/// O que a trava diz de uma janela ou de um site.
#[derive(Debug, PartialEq)]
pub enum Hold {
    /// Não é com ela: valem as regras de sempre.
    Free,
    /// Um passe pago com moedas, ou o grátis, abriu a fonte: nada mais a cobre.
    Opened,
    Covered(Cover),
}

#[derive(Debug, Clone, PartialEq)]
pub struct Cover {
    /// O domínio ou programa da recompensa.
    pub place: String,
    pub ends_at: u64,
    pub offer: Offer,
}

/// As saídas da tela da trava, além de voltar para a tarefa e da emergência.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Offer {
    pub passes: Vec<OfferedPass>,
    /// A recompensa que o passe grátis de hoje abriria, se ele ainda existe.
    pub free_reward_id: Option<String>,
    /// `focus` ou `contract`: os passes esperam ele acabar.
    pub held_by: Option<&'static str>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfferedPass {
    pub id: String,
    pub name: String,
    pub minutes: u64,
}

/// O passe que está correndo.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Running {
    #[serde(skip)]
    pub id: String,
    pub name: String,
    pub until: u64,
}

/// O pedido das telas: um passe guardado ou o grátis do dia, para a fonte de uma recompensa.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PassAsk {
    PassId(String),
    RewardId(String),
}

/// A emergência apertada aqui. Vai para o disco: vale sem rede e depois de reabrir.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Released {
    at: Option<u64>,
}

impl Released {
    pub fn now(now: u64) -> Self {
        Self { at: Some(now) }
    }

    /// O backend pode ainda não saber da emergência e mandar de volta a trava daquele dia.
    pub fn apply(&self, lock: &mut SourceLock) {
        if let Some(at) = self.at {
            lock.windows.retain(|window| !holds(window, at));
        }
    }
}

/// Minutos que faltam, sem dizer "0 min" a quem ainda tem tempo.
pub fn minutes_left(ms: u64) -> u64 {
    ms.div_ceil(60_000)
}

fn holds(window: &Window, now: u64) -> bool {
    (window.starts_at..window.ends_at).contains(&now)
}

fn hits(source: &Pattern, front: &Front) -> bool {
    let pattern = source.pattern.trim().to_lowercase();
    if pattern.is_empty() {
        return false;
    }
    match source.match_type.as_str() {
        "app" => same_app(&front.exe.to_lowercase(), &pattern),
        "domain" => front.host.is_some_and(|host| same_domain(&host.to_lowercase(), &pattern)),
        "youtube-channel" => {
            front.youtube_channel_id.is_some_and(|id| id == source.pattern)
                || front.youtube_handle.is_some_and(|handle| handle.eq_ignore_ascii_case(&source.pattern))
        }
        _ => false,
    }
}

impl SourceLock {
    pub fn window_at(&self, now: u64) -> Option<&Window> {
        self.windows.iter().find(|window| holds(window, now))
    }

    pub fn has_source(&self, front: &Front) -> bool {
        self.sources.iter().any(|locked| hits(&locked.source, front))
    }

    fn has_youtube_channel_source(&self) -> bool {
        self.sources.iter().any(|locked| locked.source.match_type == "youtube-channel")
    }

    pub fn running(&self, now: u64) -> Option<Running> {
        self.window_at(now)?;
        self.passes.iter().find_map(|pass| {
            let until = pass.running_until.filter(|&until| now < until)?;
            Some(Running { id: pass.id.clone(), name: pass.name.clone(), until })
        })
    }
}

/// O que segura os passes agora. A pausa do cronômetro não segura.
fn held_by(sync: &SyncData, now: u64) -> Option<&'static str> {
    if sync.contract_at(now).is_some() {
        return Some("contract");
    }
    let focus = sync.focus.as_ref().filter(|phase| now < phase.ends_at && !phase.is_break());
    focus.map(|_| "focus")
}

pub fn hold(sync: &SyncData, front: &Front, now: u64) -> Hold {
    let Some(lock) = &sync.lock else { return Hold::Free };
    let Some(window) = lock.window_at(now) else { return Hold::Free };
    let on_youtube = front.host.is_some_and(|host| {
        crate::matcher::same_domain(&host.to_lowercase(), "youtube.com")
    });
    let study_channel = on_youtube
        && (front.youtube_channel_id.is_some_and(|id| lock.study_channels.iter().any(|item| item == id))
            || front.youtube_handle.is_some_and(|handle| {
                lock.study_channels.iter().any(|item| item.eq_ignore_ascii_case(handle))
            }));
    if study_channel && front.youtube_surface != Some("feed") {
        return Hold::Free;
    }
    let Some(locked) = lock.sources.iter().find(|locked| hits(&locked.source, front)) else {
        if on_youtube && front.youtube_surface == Some("feed") && lock.has_youtube_channel_source() {
            let held_by = held_by(sync, now);
            return Hold::Covered(Cover {
                place: "youtube.com".into(),
                ends_at: window.ends_at,
                offer: Offer {
                    passes: vec![],
                    free_reward_id: None,
                    held_by,
                },
            });
        }
        return Hold::Free;
    };
    // a whitelist da pessoa não abre a fonte que ela mesma trancou; a lista fixa, sim
    if is_fixed(sync, front) {
        return Hold::Free;
    }
    let held_by = held_by(sync, now);
    let opens = |sources: &[Pattern]| sources.iter().any(|source| hits(source, front));
    let is_running = |until: Option<u64>| until.is_some_and(|until| now < until);
    if held_by.is_none() && lock.passes.iter().any(|p| is_running(p.running_until) && opens(&p.sources)) {
        return Hold::Opened;
    }
    let passes = lock.passes.iter().filter(|pass| opens(&pass.sources) && pass.remaining_ms > 0);
    // um passe cuja hora já passou aqui, e que o backend ainda não tirou da lista, não serve mais
    let passes = passes.filter(|pass| pass.running_until.is_none_or(|until| now < until));
    Hold::Covered(Cover {
        place: locked.source.pattern.clone(),
        ends_at: window.ends_at,
        offer: Offer {
            passes: passes
                .map(|pass| OfferedPass {
                    id: pass.id.clone(),
                    name: pass.name.clone(),
                    minutes: minutes_left(pass.remaining_ms),
                })
                .collect(),
            free_reward_id: lock.free_available.then(|| locked.reward_id.clone()),
            held_by,
        },
    })
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::{
        contract::tests::contract,
        model::{FocusPhase, LockedSource, Pass},
    };

    const MIN: u64 = 60_000;

    fn pattern(match_type: &str, pattern: &str) -> Pattern {
        Pattern { match_type: match_type.into(), pattern: pattern.into() }
    }

    pub fn pass(id: &str, running_until: Option<u64>) -> Pass {
        Pass {
            id: id.into(),
            name: "Mangá".into(),
            sources: vec![pattern("domain", "manga.com"), pattern("app", "leitor.exe")],
            remaining_ms: 30 * MIN,
            running_until,
        }
    }

    /// Trancado de 0 a 10 horas, com um site e um programa.
    pub fn locked(passes: Vec<Pass>) -> SyncData {
        let source = |source| LockedSource { source, reward_id: "r1".into() };
        SyncData {
            active: true,
            lock: Some(SourceLock {
                windows: vec![Window { starts_at: 0, ends_at: 600 * MIN }],
                sources: vec![source(pattern("domain", "manga.com")), source(pattern("app", "leitor.exe"))],
                study_channels: vec![],
                passes,
                free_available: true,
                task: Some("Capítulo 3".into()),
            }),
            ..Default::default()
        }
    }

    fn site(host: &str) -> Front<'_> {
        Front { exe: "chrome.exe", title: "", host: Some(host), ..Default::default() }
    }

    fn cover(sync: &SyncData, now: u64) -> Option<Cover> {
        match hold(sync, &site("manga.com"), now) {
            Hold::Covered(cover) => Some(cover),
            _ => None,
        }
    }

    #[test]
    fn tranca_so_as_fontes_dela_e_so_no_horario() {
        let sync = locked(vec![]);
        let found = cover(&sync, 0).unwrap();
        assert_eq!((found.place.as_str(), found.ends_at), ("manga.com", 600 * MIN));
        assert_eq!(found.offer.free_reward_id.as_deref(), Some("r1"));
        assert!(matches!(hold(&sync, &site("m.Manga.com"), 0), Hold::Covered(_)));
        assert_eq!(hold(&sync, &site("estudo.com"), 0), Hold::Free);
        assert_eq!(hold(&sync, &site("manga.com"), 600 * MIN), Hold::Free);
        let app = Front { exe: "Leitor.exe", title: "", host: None, ..Default::default() };
        assert!(matches!(hold(&sync, &app, 0), Hold::Covered(_)));
        assert_eq!(hold(&SyncData::default(), &app, 0), Hold::Free);
    }

    #[test]
    fn a_lista_fixa_abre_e_a_whitelist_da_pessoa_nao() {
        let mut sync = locked(vec![]);
        sync.ignored = vec![pattern("domain", "manga.com")];
        assert!(cover(&sync, 0).is_some());
        sync.fixed_allowlist = vec![pattern("domain", "manga.com")];
        assert_eq!(hold(&sync, &site("manga.com"), 0), Hold::Free);
    }

    #[test]
    fn o_passe_abre_a_fonte_dele_ate_a_hora_e_depois_nao_e_oferecido() {
        let mut sync = locked(vec![pass("p1", Some(30 * MIN))]);
        sync.lock
            .as_mut()
            .unwrap()
            .sources
            .push(LockedSource { source: pattern("domain", "videos.com"), reward_id: "r2".into() });
        assert_eq!(hold(&sync, &site("manga.com"), 0), Hold::Opened);
        assert!(matches!(hold(&sync, &site("videos.com"), 0), Hold::Covered(_)));
        assert_eq!(cover(&sync, 30 * MIN).unwrap().offer.passes, []);
        let lock = sync.lock.unwrap();
        assert_eq!(lock.running(0).unwrap().until, 30 * MIN);
        assert_eq!(lock.running(30 * MIN), None);
    }

    #[test]
    fn foco_e_contrato_ganham_do_passe_e_a_pausa_nao() {
        let mut sync = locked(vec![pass("p1", Some(30 * MIN)), pass("p2", None)]);
        let phase = |phase: &str| FocusPhase { phase: phase.into(), ends_at: 25 * MIN, task_name: None };
        sync.focus = Some(phase("focus"));
        let offer = cover(&sync, 0).unwrap().offer;
        assert_eq!((offer.held_by, offer.passes.len()), (Some("focus"), 2));
        assert_eq!(offer.passes[1].minutes, 30);
        assert_eq!(hold(&sync, &site("manga.com"), 25 * MIN), Hold::Opened);
        sync.focus = Some(phase("break"));
        assert_eq!(hold(&sync, &site("manga.com"), 0), Hold::Opened);
        sync.contract = Some(contract(0, 60 * MIN));
        assert_eq!(cover(&sync, 0).unwrap().offer.held_by, Some("contract"));
    }

    #[test]
    fn a_emergencia_tira_so_a_trava_daquele_dia() {
        let mut lock = locked(vec![]).lock.unwrap();
        lock.windows.push(Window { starts_at: 1_440 * MIN, ends_at: 2_000 * MIN });
        Released::default().apply(&mut lock);
        assert_eq!(lock.windows.len(), 2);
        Released::now(100 * MIN).apply(&mut lock);
        assert_eq!(lock.windows, [Window { starts_at: 1_440 * MIN, ends_at: 2_000 * MIN }]);
    }

    #[test]
    fn canais_do_youtube_respeitam_recompensas_estudo_e_falha_segura() {
        let mut sync = locked(vec![]);
        let lock = sync.lock.as_mut().unwrap();
        lock.sources = vec![LockedSource {
            source: pattern("youtube-channel", "@reward"),
            reward_id: "reward-1".into(),
        }];
        lock.study_channels = vec!["@study".into()];

        let youtube = |handle, surface| Front {
            exe: "chrome.exe",
            title: "",
            host: Some("www.youtube.com"),
            youtube_channel_id: None,
            youtube_handle: handle,
            youtube_surface: Some(surface),
        };

        assert!(matches!(hold(&sync, &youtube(Some("@reward"), "video"), 0), Hold::Covered(_)));
        assert_eq!(hold(&sync, &youtube(Some("@other"), "channel"), 0), Hold::Free);
        assert_eq!(hold(&sync, &youtube(Some("@study"), "video"), 0), Hold::Free);
        assert_eq!(hold(&sync, &youtube(None, "video"), 0), Hold::Free);
        assert!(matches!(hold(&sync, &youtube(None, "feed"), 0), Hold::Covered(_)));

        let reward_pass = Pass {
            sources: vec![pattern("youtube-channel", "@reward")],
            running_until: Some(30 * MIN),
            ..pass("p1", Some(30 * MIN))
        };
        sync.lock.as_mut().unwrap().passes = vec![reward_pass];
        assert_eq!(hold(&sync, &youtube(Some("@reward"), "video"), 0), Hold::Opened);
        assert_eq!(hold(&sync, &youtube(Some("@other"), "channel"), 0), Hold::Free);
    }

    #[test]
    fn entende_o_que_o_backend_manda() {
        let body = r#"{"active":true,"lock":{
            "windows":[{"day":"2026-12-23","startsAt":1,"endsAt":9}],
            "sources":[{"matchType":"domain","pattern":"manga.com","rewardId":"r1"}],
            "passes":[{"id":"p1","kind":"paid","rewardId":"r1","name":"Mangá","minutes":30,"remainingMs":1800000,
                "sources":[{"matchType":"domain","pattern":"manga.com"}],"runningUntil":null,"started":false}],
            "freeAvailable":false}}"#;
        let sync: SyncData = serde_json::from_str(body).unwrap();
        let offer = cover(&sync, 1).unwrap().offer;
        assert_eq!((offer.passes[0].id.as_str(), offer.free_reward_id), ("p1", None));
        // o que vai para o disco volta igual
        let saved = serde_json::to_string(&sync).unwrap();
        assert_eq!(serde_json::from_str::<SyncData>(&saved).unwrap(), sync);
        // backend antigo, ou sem trava nestes dias
        assert_eq!(serde_json::from_str::<SyncData>(r#"{"active":true,"lock":null}"#).unwrap().lock, None);
        assert_eq!(serde_json::from_str::<SyncData>(r#"{"active":true}"#).unwrap().lock, None);
    }
}
