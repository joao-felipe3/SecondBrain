//! O trabalho do Guardião, sem nada de janela: observar, juntar visitas, sincronizar e enviar.

use std::{
    collections::VecDeque,
    sync::{Condvar, Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use serde::Serialize;

use crate::{
    backend::{Backend, Delivery, Failure, Presence},
    block::{
        is_hard_phase, lock_phase, pass_until, reminder, site_block, source_of, Allowed, SiteBlock,
        SiteChoice,
    },
    bridge::{Browser, Reply, TabReport, Tabs},
    clock::{now_ms, tz_offset_minutes},
    companion::{self, Companion},
    contract::{event, Pulse, Watcher},
    documents::{look, Memory, LOOK_MS},
    escalation::{
        local_day, local_day_end_ms, DailyEscalation, EscalationLevel, ESCALATION_HARD, ESCALATION_SOFT,
        ESCALATION_WARN,
    },
    foreground::{Foreground, WindowAction},
    intention::{message, rule_for, Choice, Prompt, PromptView, Quiet, SNOOZE_MS, TIMEOUT_MS},
    lock::{hold, minutes_left, Cover, Hold, Offer, PassAsk, Released, LOCK, WARN_MS},
    matcher::{classify, is_fixed, Front},
    model::{
        AppAction, ContractEvent, Decision, EscalationRelease, FocusPhase, LockRelease, Notice, Outgoing,
        Rule, SyncData, WorkSpan, CONTRACT,
    },
    quota::{crossed, tooltip},
    store::{Settings, Store},
    visits::{iso_utc, Part, Seen, Tracker},
    work::{task_in_front, Work, IDLE_MS},
};

const SETTINGS: &str = "settings.json";
/// A credencial deste aparelho, cifrada pelo Windows.
const CREDENTIAL: &str = "credential.bin";
const LAST_SYNC: &str = "last-sync.json";
const QUEUE: &str = "queue.json";
const QUIET: &str = "quiet.json";
const CONTRACT_FILE: &str = "contract.json";
const DOCUMENTS: &str = "documents.json";
const LOCK_FILE: &str = "lock.json";
const ESCALATION_FILE: &str = "escalation.json";
const SYNC_EVERY: Duration = Duration::from_secs(30);
/// Com um contrato valendo ou a tela da trava aberta, o que se faz no app não pode demorar a chegar aqui.
const SYNC_SOON: Duration = Duration::from_secs(10);
/// Quanto tempo o pedido de sair do site espera a extensão.
const LEAVE_MS: u64 = 10_000;
/// Até esta idade, a sincronização ainda diz se há uma sessão ou um passe correndo.
const FRESH_SYNC_MS: u64 = 5_000;
/// Sem o backend por muito tempo, os sinais mais velhos saem primeiro.
const MAX_QUEUE: usize = 500;
const MAX_RECENT: usize = 20;

#[derive(Default)]
struct State {
    settings: Settings,
    sync: SyncData,
    queue: Vec<Outgoing>,
    tracker: Tracker,
    work: Work,
    documents: Memory,
    looked_ms: Option<u64>,
    last_sync_ms: Option<u64>,
    error: Option<String>,
    /// O servidor pede uma credencial, ou não aceita mais a guardada.
    needs_login: bool,
    recent: VecDeque<Recent>,
    tabs: Tabs,
    /// O último navegador visto na frente, para avisar se falta a extensão nele.
    browser: Option<Browser>,
    bridge_error: Option<String>,
    quiet: Quiet,
    prompt: Option<Prompt>,
    /// A visita em que já se decidiu mostrar ou não a tela.
    checked_visit: Option<u64>,
    /// Depois de "5 minutos e volto", quando perguntar de novo na mesma visita.
    recheck_ms: Option<u64>,
    /// A última visita que já pediu uma sincronização.
    refreshed_visit: Option<u64>,
    allowed: Allowed,
    leave: Option<Leave>,
    notice: Option<(Notice, u64)>,
    watcher: Watcher,
    released: Released,
    escalation: DailyEscalation,
    companion: Companion,
    /// Muda a cada passe que começa aqui: uma sincronização pedida antes disso traria a trava velha.
    lock_version: u64,
    /// O passe que já ganhou o aviso de que está acabando, e até quando ele ia.
    warned: Option<(String, u64)>,
}

/// Quanto tempo o cartão da cota fica no canto da tela.
const NOTICE_MS: u64 = 12_000;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    category: String,
    used_seconds: u64,
    quota_minutes: Option<f64>,
}

impl State {
    fn failed(&mut self, failure: Failure, now: u64) {
        let needs_login = failure == Failure::NeedsLogin;
        self.error = Some(match failure {
            Failure::Other(message) => message,
            Failure::NeedsLogin if self.settings.token.is_some() => {
                "a credencial deste aparelho não vale mais".into()
            }
            Failure::NeedsLogin => "o servidor pede a credencial deste aparelho".into(),
        });
        if needs_login && !self.needs_login {
            // um aviso só: depois disso, a bandeja e a janela continuam dizendo
            let notice = Notice {
                title: "O Guardião precisa entrar de novo".into(),
                message: "Crie uma credencial no app, em Configurações, Vigília. Nada se perde até lá."
                    .into(),
                category: String::new(),
                used_minutes: 0,
                quota_minutes: 0.0,
            };
            self.notice = Some((notice, now + NOTICE_MS));
        }
        // sem rede não dá para saber: continua valendo o que o servidor disse por último
        self.needs_login |= needs_login;
    }

    /// O tempo de hoje: o que o backend já somou, o que espera na fila e a visita aberta.
    fn used_ms(&self, category: &str) -> u64 {
        let queued: u64 = self
            .queue
            .iter()
            .filter_map(|item| match item {
                Outgoing::Signal(s) if s.dopamine_category == category => Some(s.duration_seconds),
                _ => None,
            })
            .sum();
        let synced = self.sync.usage.get(category).copied().unwrap_or(0);
        (synced + queued) * 1000 + self.tracker.open_ms(category)
    }

    /// A última sincronização já pode ter ficado para trás.
    fn is_stale(&self, now: u64) -> bool {
        self.last_sync_ms.is_none_or(|at| now.saturating_sub(at) > FRESH_SYNC_MS)
    }

    fn presence(&self, now: u64) -> Presence {
        Presence { extension: self.browser.map(|browser| self.tabs.is_alive(browser, now)) }
    }

    /// Um cartão avisa quando o passe está no fim: a fonte volta a se cobrir sozinha.
    fn warn_pass(&mut self, now: u64) {
        let Some(pass) = self.sync.lock.as_ref().and_then(|lock| lock.running(now)) else { return };
        let left = pass.until - now;
        let key = (pass.id, pass.until);
        if left > WARN_MS || self.warned.as_ref() == Some(&key) {
            return;
        }
        self.warned = Some(key);
        let minutes = minutes_left(left);
        let notice = Notice {
            title: format!("{}: {minutes} min de passe", pass.name),
            message: "Depois disso, a fonte volta a ficar coberta. A aba continua onde está.".into(),
            category: String::new(),
            used_minutes: 0,
            quota_minutes: 0.0,
        };
        self.notice = Some((notice, now + NOTICE_MS));
    }

    /// Com a tela da trava aberta, um passe ou a emergência podem ter vindo do app: atualiza o que ela oferece, ou a
    /// tira. Devolve a janela que ela cobria, se já não cobre.
    fn refresh_offer(&mut self, now: u64) -> Option<isize> {
        let prompt = self.prompt.as_mut().filter(|prompt| prompt.offer.is_some())?;
        let front = Front { exe: &prompt.exe, title: "", host: prompt.host.as_deref(), ..Default::default() };
        if let Hold::Covered(cover) = hold(&self.sync, &front, now) {
            prompt.offer = Some(cover.offer);
            return None;
        }
        self.prompt.take().map(|prompt| prompt.window)
    }

    fn usage(&self) -> Vec<Usage> {
        self.sync
            .categories
            .iter()
            .filter(|category| category.enabled)
            .map(|category| Usage {
                used_seconds: self.used_ms(&category.id) / 1000,
                quota_minutes: category.daily_quota_minutes,
                category: category.id.clone(),
            })
            .filter(|row| row.quota_minutes.is_some() || row.used_seconds > 0)
            .collect()
    }
}

struct Leave {
    browser: Browser,
    host: Option<String>,
    until_ms: u64,
}

/// O que fazer com a janela que estava na frente depois da escolha.
#[derive(Debug, PartialEq)]
pub struct HandBack {
    pub window: isize,
    pub action: WindowAction,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recent {
    at_ms: u64,
    category: String,
    app: String,
    seconds: u64,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContractStatus {
    active: bool,
    starts_at: u64,
    ends_at: u64,
    categories: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    backend_url: String,
    app_url: String,
    user_id: String,
    paused: bool,
    paused_until_ms: Option<u64>,
    companion: bool,
    companion_focus_only: bool,
    companion_moods: bool,
    /// Fora do horário de intervir.
    quiet_hours: bool,
    /// `focus` ou `break` enquanto o bloqueio suave vale.
    soft_phase: Option<String>,
    /// O contrato de foco que vale agora ou o próximo.
    contract: Option<ContractStatus>,
    active_in_app: bool,
    connected: bool,
    needs_login: bool,
    has_credential: bool,
    error: Option<String>,
    last_sync_ms: Option<u64>,
    current_category: Option<String>,
    usage: Vec<Usage>,
    rules: usize,
    sources: usize,
    domains: usize,
    /// Quantos vínculos de tarefa ele reconhece.
    work_links: usize,
    /// Em quantos arquivos ele conta palavras.
    documents: usize,
    /// Navegador em uso sem a extensão ativa.
    missing_extension: Option<&'static str>,
    bridge_error: Option<String>,
    pending: usize,
    recent: Vec<Recent>,
}

pub struct Guardian {
    state: Mutex<State>,
    store: Store,
    backend: Backend,
    wake: (Mutex<bool>, Condvar),
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Guardian {
    pub fn new(store: Store) -> Self {
        let state = State {
            settings: Settings { token: store.load_secret(CREDENTIAL), ..store.load(SETTINGS) },
            sync: store.load(LAST_SYNC),
            queue: store.load(QUEUE),
            quiet: store.load(QUIET),
            watcher: Watcher::new(store.load(CONTRACT_FILE)),
            documents: store.load(DOCUMENTS),
            released: store.load(LOCK_FILE),
            escalation: store.load(ESCALATION_FILE),
            ..Default::default()
        };
        store.save(SETTINGS, &state.settings);
        Self { state: Mutex::new(state), store, backend: Backend::default(), wake: Default::default() }
    }

    /// Uma leitura. Pausado aqui ou no app, a janela ativa nem é consultada.
    pub fn tick(&self, now: u64, read: impl FnOnce() -> Option<Foreground>) {
        let mut guard = lock(&self.state);
        let state = &mut *guard;
        if state.settings.paused && state.settings.paused_until_ms.is_some_and(|until| now >= until) {
            state.settings.paused = false;
            state.settings.paused_until_ms = None;
            self.store.save(SETTINGS, &state.settings);
        }
        state.companion.follow_focus(state.sync.focus.as_ref(), now);
        let paused = state.settings.paused || !state.sync.active;
        let contract = state.sync.contract_at(now).cloned();
        if let Some(contract) = &contract {
            let breach = state.watcher.pause(contract, paused, now);
            self.record(state, breach);
        }
        if paused {
            state.prompt = None;
            // o cartão da cota perde o sentido; o de entrar de novo, não: na primeira conexão nada está ativo ainda
            state.notice.take_if(|(notice, _)| !notice.category.is_empty());
            let span = state.work.close();
            self.enqueue_work(state, span);
            let parts = state.tracker.close().into_iter().collect();
            return self.enqueue(state, parts);
        }
        state.warn_pass(now);
        state.refresh_offer(now);
        let tz = tz_offset_minutes().unwrap_or(0);
        let today = local_day(now, tz);
        if state.escalation.reset_if_new_day(&today) {
            self.store.save(ESCALATION_FILE, &state.escalation);
        }
        if let Some(prompt) = &state.prompt {
            // com a tela aberta, quem está na frente é o próprio Guardião
            if now.saturating_sub(prompt.opened_ms) >= TIMEOUT_MS {
                self.decide(state, Choice::Dismiss, now);
            }
            return;
        }

        let front = read();
        let window = front.as_ref().map_or(0, |f| f.window);
        let browser = front.as_ref().and_then(|f| Browser::from_exe(&f.exe));
        state.browser = browser.or(state.browser);
        if let Some((contract, browser)) = contract.as_ref().zip(browser) {
            let alive = state.tabs.is_alive(browser, now);
            let breach = state.watcher.browser(contract, browser, alive, now);
            self.record(state, breach);
        }
        let host = browser.and_then(|b| state.tabs.host(b, now)).map(str::to_string);
        // o cronômetro já conta este tempo: com ele ligado, nada é deduzido
        let spans = if state.sync.focus.as_ref().is_some_and(|phase| now < phase.ends_at) {
            state.work.close().into_iter().collect()
        } else {
            let task = front.as_ref().filter(|f| f.idle_ms < IDLE_MS).and_then(|f| {
                let front =
                    Front { exe: &f.exe, title: &f.title, host: host.as_deref(), ..Default::default() };
                task_in_front(&state.sync.work_links, &front)
            });
            state.work.observe(now, task)
        };
        self.enqueue_work(state, spans);
        let mut fixed = false;
        let mut locked = Hold::Free;
        let exe = front.as_ref().map(|f| f.exe.clone()).unwrap_or_default();
        let seen = front.and_then(|f| {
            let front = Front { exe: &f.exe, title: &f.title, host: host.as_deref(), ..Default::default() };
            fixed = is_fixed(&state.sync, &front);
            locked = hold(&state.sync, &front, now);
            classify(&state.sync, &front).map(|found| Seen { category: found.category, app: found.place })
        });
        let current = seen.clone();
        let category = seen.as_ref().map(|seen| seen.category.clone()).unwrap_or_default();
        let before = state.used_ms(&category);
        let parts = state.tracker.observe(now, seen);
        self.enqueue(state, parts);
        let after = state.used_ms(&category);
        if current.is_some()
            && state.sync.may_intervene(now)
            && crossed(&state.sync, &category, before, after)
        {
            let part = state.tracker.split(now).into_iter().collect();
            self.enqueue(state, part);
        }
        let covered = browser.is_some_and(|b| state.tabs.covers_tab(b, now));
        match locked {
            Hold::Free => {}
            // foi pago com moedas: nem a pergunta da regra aparece
            Hold::Opened => return,
            Hold::Covered(cover) => {
                if !covered {
                    let ask = lock_ask(state, cover, category, now);
                    state.prompt = Some(ask.into_prompt(now, window, browser, host, exe));
                    show_distraction(state, now, &today);
                }
                return;
            }
        }
        if let Some(current) = current {
            let visit = state.tracker.visit_id();
            if visit != state.refreshed_visit {
                // o cronômetro pode ter começado depois da última sincronização
                state.refreshed_visit = visit;
                self.wake();
            }
            state.prompt = next_prompt(state, now, current, covered, fixed, tz, &today)
                .map(|ask| ask.into_prompt(now, window, browser, host, exe));
            show_distraction(state, now, &today);
        }
    }

    pub fn prompt(&self) -> Option<PromptView> {
        lock(&self.state).prompt.as_ref().map(|prompt| PromptView {
            message: prompt.message.clone(),
            phase: prompt.phase.as_ref().map(|phase| phase.phase.clone()),
            category: prompt.category.clone(),
            place: prompt.place.clone(),
            offer: prompt.offer.clone(),
            hard: prompt.hard,
        })
    }

    /// A escolha na tela da intenção. Sem tela aberta, não faz nada.
    pub fn choose(&self, choice: Choice, now: u64) -> Option<HandBack> {
        self.decide(&mut lock(&self.state), choice, now)
    }

    fn decide(&self, state: &mut State, choice: Choice, now: u64) -> Option<HandBack> {
        let prompt = state.prompt.take()?;
        // em bloqueio duro (trava, contrato ou nível 2 da escalada), fechar ou tentar passar também volta
        let is_lock = prompt.offer.is_some();
        let is_hard = prompt.hard || is_lock;
        let choice = if is_hard { Choice::Back } else { choice };
        if !is_hard {
            if let Some(rule) = &prompt.rule {
                state.quiet.after(rule, choice, now);
                self.store.save(QUIET, &state.quiet);
                state.recheck_ms = (choice == Choice::Snooze).then_some(now + SNOOZE_MS);
            }
            if let Some(phase) = &prompt.phase {
                let until = pass_until(&phase.phase, phase.ends_at, now);
                state.allowed.after(&prompt.place, choice, until, now);
            }
            if matches!(choice, Choice::Pass | Choice::Snooze)
                && state.sync.escalation.enabled
                && !prompt.category.is_empty()
            {
                let today = local_day(now, tz_offset_minutes().unwrap_or(0));
                state.escalation.record_reincidence(&prompt.category, &today);
                self.store.save(ESCALATION_FILE, &state.escalation);
            }
        }

        let action = if choice == Choice::Back {
            state.companion.back(now);
            let parts = state.tracker.close().into_iter().collect();
            self.enqueue(state, parts);
            // no navegador, minimizar ou fechar levaria junto a aba do trabalho: a extensão troca só a aba
            match prompt.browser.filter(|&browser| state.tabs.is_alive(browser, now)) {
                Some(browser) => {
                    state.leave = Some(Leave { browser, host: prompt.host, until_ms: now + LEAVE_MS });
                    WindowAction::Focus
                }
                None if is_hard && prompt.app_action == AppAction::Close => WindowAction::Close,
                None => WindowAction::Minimize,
            }
        } else {
            state.tracker.resume(now);
            WindowAction::Focus
        };

        if is_lock {
            // nada a contar: ao app só interessam os passes e as emergências
            return Some(HandBack { window: prompt.window, action });
        }
        self.store.log(&format!("{} {} {} escolha: {choice:?}", iso_utc(now), prompt.category, prompt.place));
        let rule_id = prompt.rule.map(|rule| rule.id);
        state.queue.push(Outgoing::Decision(Decision {
            client_event_id: format!(
                "escolha-{}-{}",
                prompt.opened_ms,
                rule_id.as_deref().unwrap_or("sessao")
            ),
            rule_id,
            phase: prompt.phase.map(|phase| phase.phase),
            category: Some(prompt.category),
            choice,
            occurred_at: iso_utc(now),
        }));
        self.save_queue(state);
        Some(HandBack { window: prompt.window, action })
    }

    /// A escolha na página que a extensão pôs no lugar do site. Devolve para onde ir, em "voltar para a tarefa".
    pub fn choose_site(&self, site: SiteChoice, now: u64) -> Option<String> {
        let mut state = lock(&self.state);
        if site.choice == Choice::Back || is_hard_phase(&site.phase) {
            state.companion.back(now);
        }
        if site.phase == LOCK {
            return (site.choice == Choice::Back).then(|| state.settings.app_url.clone());
        }
        let hard = is_hard_phase(&site.phase);
        let choice = if hard { Choice::Back } else { site.choice };
        if !hard {
            let until = pass_until(&site.phase, site.ends_at, now);
            state.allowed.after(&site.place, choice, until, now);
            if matches!(choice, Choice::Pass | Choice::Snooze) && state.sync.escalation.enabled {
                if let Some(category) = &site.category {
                    let today = local_day(now, tz_offset_minutes().unwrap_or(0));
                    state.escalation.record_reincidence(category, &today);
                    self.store.save(ESCALATION_FILE, &state.escalation);
                }
            }
        }
        let category = site.category.as_deref().unwrap_or("pausa");
        self.store.log(&format!("{} {category} {} escolha: {:?}", iso_utc(now), site.place, choice));
        state.queue.push(Outgoing::Decision(Decision {
            client_event_id: format!("site-{now}"),
            rule_id: None,
            phase: Some(site.phase),
            category: site.category,
            choice,
            occurred_at: iso_utc(now),
        }));
        self.save_queue(&mut state);
        (choice == Choice::Back).then(|| state.settings.app_url.clone())
    }

    /// Aviso da extensão. Pausado, o domínio é jogado fora; a resposta diz a ela o que mostrar.
    pub fn report_tab(&self, report: TabReport, now: u64) -> Reply {
        let mut state = lock(&self.state);
        let youtube_channel_id = report.youtube_channel_id.clone();
        let youtube_handle = report.youtube_handle.clone();
        let youtube_surface = report.youtube_surface.clone();
        let leaving = state.leave.as_ref().is_some_and(|leave| {
            report.focused
                && now < leave.until_ms
                && report.browser == leave.browser
                && report.host.as_deref().map(str::to_lowercase) == leave.host
        });
        let (browser, can_block) = (report.browser, report.focused && report.can_block);
        let host = report.host.clone().filter(|_| can_block && !leaving);
        state.tabs.report(report, now);
        let reply = if state.settings.paused {
            "paused"
        } else if state.sync.active {
            "watching"
        } else if state.last_sync_ms.is_none() {
            "disconnected"
        } else {
            "off"
        };
        if reply != "watching" {
            state.tabs.forget_hosts();
        }
        if leaving {
            state.leave = None;
        }
        let mut answer = Reply {
            state: reply,
            leave: leaving.then(|| state.settings.app_url.clone()),
            ..Default::default()
        };
        if reply == "watching" {
            answer.pass = state.sync.lock.as_ref().and_then(|lock| lock.running(now));
        }
        if let Some(host) = host.filter(|_| reply == "watching") {
            let front = Front {
                exe: browser.exe(),
                title: "",
                host: Some(&host),
                youtube_channel_id: youtube_channel_id.as_deref(),
                youtube_handle: youtube_handle.as_deref(),
                youtube_surface: youtube_surface.as_deref(),
            };
            answer.block = site_block(
                &state.sync,
                &state.allowed,
                &state.escalation,
                tz_offset_minutes().unwrap_or(0),
                &front,
                now,
            );
            let known = source_of(&state.sync, browser.exe(), &host, true).is_some()
                || state.sync.lock.as_ref().is_some_and(|lock| lock.has_source(&front));
            if let Some(block) = &answer.block {
                let insisting = matches!(block.phase.as_str(), ESCALATION_SOFT | ESCALATION_HARD);
                let today = local_day(now, tz_offset_minutes().unwrap_or(0));
                state.companion.distraction(&host, insisting, &today, now);
            }
            // também com sessão conhecida: ela pode ter passado do foco para a pausa
            if state.is_stale(now) && answer.block.is_none() && known {
                answer.again = true;
                self.wake();
            }
            answer.youtube_warning = youtube_surface.as_deref() == Some("video")
                && youtube_channel_id.is_none()
                && youtube_handle.is_none()
                && state.sync.lock.as_ref().is_some_and(|lock| {
                    lock.window_at(now).is_some()
                        && lock.sources.iter().any(|source| source.source.match_type == "youtube-channel")
                        && !lock.sources.iter().any(|source| {
                            source.source.match_type == "domain"
                                && crate::matcher::same_domain(
                                    "youtube.com",
                                    &source.source.pattern.to_lowercase(),
                                )
                        })
                });
        }
        answer
    }

    /// A página que cobre o site pergunta se ainda precisa cobrir, e o que oferecer. Não conta como visita.
    pub fn look_at_site(
        &self,
        browser: Browser,
        host: &str,
        youtube_channel_id: Option<&str>,
        youtube_handle: Option<&str>,
        youtube_surface: Option<&str>,
        now: u64,
    ) -> Option<SiteBlock> {
        let state = lock(&self.state);
        if state.settings.paused || !state.sync.active {
            return None;
        }
        if state.is_stale(now) {
            self.wake();
        }
        site_block(
            &state.sync,
            &state.allowed,
            &state.escalation,
            tz_offset_minutes().unwrap_or(0),
            &Front {
                exe: browser.exe(),
                title: "",
                host: Some(host),
                youtube_channel_id,
                youtube_handle,
                youtube_surface,
            },
            now,
        )
    }

    /// Começa um passe pela tela daqui ou pela página da extensão. A rede fica fora da trava do estado.
    pub fn start_pass(&self, ask: &PassAsk, now: u64) -> Result<(), String> {
        let settings = lock(&self.state).settings.clone();
        let mut fresh = self.backend.start_pass(&settings, ask)?;
        let mut state = lock(&self.state);
        if !same_connection(&state.settings, &settings) {
            return Err("A conexão mudou. Tente de novo.".into());
        }
        state.released.apply(&mut fresh);
        // a tarefa em andamento só vem na sincronização
        fresh.task = state.sync.lock.take().and_then(|old| old.task);
        state.sync.lock = Some(fresh);
        state.lock_version += 1;
        self.store.save(LAST_SYNC, &state.sync);
        self.store.log(&format!("{} passe começou", iso_utc(now)));
        Ok(())
    }

    /// O passe abriu a fonte: tira a tela da trava e diz qual janela volta para a frente.
    pub fn release_prompt(&self, now: u64) -> Option<HandBack> {
        let window = lock(&self.state).refresh_offer(now)?;
        Some(HandBack { window, action: WindowAction::Focus })
    }

    pub fn set_bridge_error(&self, error: String) {
        self.store.log(&format!("{} a ponte com a extensão não abriu: {error}", iso_utc(now_ms())));
        lock(&self.state).bridge_error = Some(error);
    }

    /// Uma vez por segundo, antes de `tick`: percebe o Guardião que ficou fechado e o relógio que mudou.
    pub fn pulse(&self, pulse: Pulse) {
        let mut state = lock(&self.state);
        let contract = state.sync.contract.clone();
        let (events, changed) = state.watcher.pulse(contract.as_ref(), pulse);
        if changed {
            self.store.save(CONTRACT_FILE, state.watcher.memory());
        }
        self.record(&mut state, events);
    }

    /// A quebra só vai para o registro. Nada é impedido nem encerrado por causa dela.
    fn record(&self, state: &mut State, events: impl IntoIterator<Item = ContractEvent>) {
        let before = state.queue.len();
        for event in events {
            self.store.log(&format!("{} contrato: {}", event.occurred_at, event.kind));
            state.queue.push(Outgoing::Contract(event));
        }
        if state.queue.len() > before {
            self.save_queue(state);
        }
    }

    /// Encerra o contrato, abre as fontes trancadas e libera a escalada dura na hora, com ou sem rede.
    pub fn emergency(&self, reason: Option<String>, now: u64) -> bool {
        let mut state = lock(&self.state);
        let contract = state.sync.contract_at(now).cloned();
        let is_locked = state.sync.lock.as_ref().is_some_and(|lock| lock.window_at(now).is_some());
        let tz = tz_offset_minutes().unwrap_or(0);
        let today = local_day(now, tz);
        let is_escalated = state.escalation.has_hard_block(&state.sync.escalation, &today);
        if contract.is_none() && !is_locked && !is_escalated {
            return false;
        }
        // o backend aceita até 200 caracteres
        let reason = reason.map(|r| r.trim().chars().take(200).collect::<String>()).filter(|r| !r.is_empty());
        if let Some(contract) = contract {
            state.companion.gave_up(now);
            state.watcher.end(&contract);
            self.store.save(CONTRACT_FILE, state.watcher.memory());
            state.sync.contract = None;
            self.record(&mut state, [event(&contract, "emergency", "", now, reason.clone())]);
        }
        if is_locked {
            let released = Released::now(now);
            self.store.save(LOCK_FILE, &released);
            if let Some(lock) = &mut state.sync.lock {
                released.apply(lock);
            }
            state.released = released;
            self.store.log(&format!("{} emergência: fontes abertas", iso_utc(now)));
            state.queue.push(Outgoing::Release(LockRelease {
                client_event_id: format!("trava-{now}"),
                occurred_at: iso_utc(now),
                reason: reason.clone(),
            }));
            self.save_queue(&mut state);
        }
        if is_escalated {
            state.escalation.release(&today);
            self.store.save(ESCALATION_FILE, &state.escalation);
            state.sync.escalation.day = today.clone();
            state.sync.escalation.released_today = true;
            self.store.log(&format!("{} emergência: escalada liberada hoje", iso_utc(now)));
            state.queue.push(Outgoing::EscalationRelease(EscalationRelease {
                client_event_id: format!("escalada-{today}-{now}"),
                occurred_at: iso_utc(now),
                tz_offset_minutes: tz,
                reason,
            }));
            self.save_queue(&mut state);
        }
        self.store.save(LAST_SYNC, &state.sync);
        state.prompt.take_if(|prompt| prompt.phase.as_ref().is_some_and(|phase| is_hard_phase(&phase.phase)));
        true
    }

    pub fn in_contract(&self, now: u64) -> bool {
        lock(&self.state).sync.contract_at(now).is_some()
    }

    /// A trava das fontes vale agora. Pausado, nada é coberto, mas ela continua combinada.
    pub fn is_locked(&self, now: u64) -> bool {
        let state = lock(&self.state);
        state.sync.active && state.sync.lock.as_ref().is_some_and(|lock| lock.window_at(now).is_some())
    }

    /// Alguma categoria está em bloqueio duro pela escalada no dia?
    pub fn is_escalated_hard(&self, now: u64) -> bool {
        let state = lock(&self.state);
        let today = local_day(now, tz_offset_minutes().unwrap_or(0));
        state.sync.active && state.escalation.has_hard_block(&state.sync.escalation, &today)
    }

    /// "Sair" no menu. Com um contrato valendo, é uma quebra, e o menu avisa antes.
    pub fn quit(&self, now: u64) {
        let mut state = lock(&self.state);
        if let Some(contract) = state.sync.contract_at(now).cloned() {
            state.watcher.forget_watch();
            self.store.save(CONTRACT_FILE, state.watcher.memory());
            self.record(&mut state, [event(&contract, "client-closed", &format!("-{now}"), now, None)]);
        }
        drop(state);
        self.finish();
    }

    fn enqueue(&self, state: &mut State, parts: Vec<Part>) {
        if parts.is_empty() {
            return;
        }
        for part in parts {
            let seconds = part.duration_ms / 1000;
            self.store.log(&format!(
                "{} {} {} {seconds}s",
                iso_utc(part.started_ms),
                part.seen.category,
                part.seen.app
            ));
            state.recent.push_front(Recent {
                at_ms: part.started_ms,
                category: part.seen.category.clone(),
                app: part.seen.app.clone(),
                seconds,
            });
            state.recent.truncate(MAX_RECENT);
            let mut signal = part.into_signal(state.sync.share_details);
            signal.tz_offset_minutes = tz_offset_minutes();
            state.queue.push(Outgoing::Signal(signal));
        }
        self.save_queue(state);
    }

    fn enqueue_work(&self, state: &mut State, spans: impl IntoIterator<Item = WorkSpan>) {
        let mut changed = false;
        for span in spans {
            changed = true;
            self.store.log(&format!(
                "{} trabalho na tarefa {} {}s",
                span.started_at, span.task_id, span.active_seconds
            ));
            // o mesmo período, maior: o pedido anterior, se ainda espera, não serve mais
            state.queue.retain(|item| {
                !matches!(item, Outgoing::Work(old)
                    if old.task_id == span.task_id && old.started_at == span.started_at)
            });
            state.queue.push(Outgoing::Work(span));
        }
        if changed {
            self.save_queue(state);
        }
    }

    fn save_queue(&self, state: &mut State) {
        let extra = state.queue.len().saturating_sub(MAX_QUEUE);
        state.queue.drain(..extra);
        self.store.save(QUEUE, &state.queue);
        self.wake();
    }

    /// Busca a configuração e manda o que está na fila. A rede fica fora da trava.
    pub fn sync(&self) {
        let (settings, presence, lock_version) = {
            let state = lock(&self.state);
            (state.settings.clone(), state.presence(now_ms()), state.lock_version)
        };
        let result = self.backend.sync(&settings, presence);
        {
            let mut state = lock(&self.state);
            if !same_connection(&state.settings, &settings) {
                return;
            }
            match result {
                Ok(mut data) => {
                    // a emergência já valeu aqui, mesmo que o backend ainda não saiba
                    data.contract.take_if(|contract| state.watcher.is_ended(&contract.id));
                    if state.lock_version != lock_version {
                        data.lock = state.sync.lock.clone();
                    }
                    if let Some(lock) = &mut data.lock {
                        state.released.apply(lock);
                    }
                    let today = local_day(now_ms(), tz_offset_minutes().unwrap_or(0));
                    if state.escalation.merge_sync(&data.escalation, &today) {
                        self.store.save(ESCALATION_FILE, &state.escalation);
                    }
                    if state.escalation.day == today && state.escalation.released_today {
                        data.escalation.day = today;
                        data.escalation.released_today = true;
                    }
                    if data != state.sync {
                        self.store.save(LAST_SYNC, &data);
                        state.sync = data;
                    }
                    state.last_sync_ms = Some(now_ms());
                    state.error = None;
                    state.needs_login = false;
                }
                Err(failure) => {
                    state.failed(failure, now_ms());
                    return;
                }
            }
        }
        self.look_at_documents(now_ms());
        self.flush(&settings);
    }

    /// Conta as palavras fora da trava: ler um arquivo grande não pode parar a leitura da janela.
    fn look_at_documents(&self, now: u64) {
        let (mut memory, documents, user) = {
            let mut state = lock(&self.state);
            if state.settings.paused || !state.sync.active {
                // o que for escrito na pausa não é contado depois
                if !state.documents.is_empty() {
                    state.documents.clear();
                    self.store.save(DOCUMENTS, &state.documents);
                }
                state.looked_ms = None;
                return;
            }
            if state.looked_ms.is_some_and(|at| now >= at && now - at < LOOK_MS) {
                return;
            }
            state.looked_ms = Some(now);
            (state.documents.clone(), state.sync.documents.clone(), state.settings.user_id.clone())
        };
        let found = look(&mut memory, &documents, now);
        let mut state = lock(&self.state);
        if state.settings.paused || state.settings.user_id != user {
            return;
        }
        if memory != state.documents {
            state.documents = memory;
            self.store.save(DOCUMENTS, &state.documents);
        }
        if found.is_empty() {
            return;
        }
        for writing in found {
            self.store.log(&format!(
                "{} escrita na tarefa {} {} palavras",
                writing.ended_at, writing.task_id, writing.new_words
            ));
            // o mesmo período, maior: o pedido anterior não serve mais
            state.queue.retain(|item| {
                !matches!(item, Outgoing::Writing(old)
                    if old.task_id == writing.task_id && old.started_at == writing.started_at)
            });
            state.queue.push(Outgoing::Writing(writing));
        }
        self.save_queue(&mut state);
    }

    fn flush(&self, settings: &Settings) {
        loop {
            let Some(item) = lock(&self.state).queue.first().cloned() else { return };
            let delivery = self.backend.send(settings, &item);
            let mut state = lock(&self.state);
            if !same_connection(&state.settings, settings) {
                return;
            }
            match delivery {
                Delivery::Retry(failure) => {
                    state.failed(failure, now_ms());
                    return;
                }
                Delivery::Refused(code) => {
                    self.store.log(&format!("{} envio recusado ({code})", iso_utc(now_ms())));
                }
                Delivery::Done(notices) => {
                    if let Outgoing::Signal(signal) = &item {
                        // até a próxima sincronização, o contador não pode andar para trás
                        *state.sync.usage.entry(signal.dopamine_category.clone()).or_default() +=
                            signal.duration_seconds;
                    }
                    if let Some(notice) = notices.into_iter().next_back() {
                        state.notice = Some((notice, now_ms() + NOTICE_MS));
                    }
                }
            }
            state.queue.retain(|queued| queued.id() != item.id());
            self.store.save(QUEUE, &state.queue);
        }
    }

    /// O cartão que deve estar no canto da tela agora.
    pub fn notice(&self, now: u64) -> Option<Notice> {
        let mut state = lock(&self.state);
        state.notice.take_if(|(_, until)| now >= *until);
        state.notice.as_ref().map(|(notice, _)| notice.clone())
    }

    pub fn dismiss_notice(&self) {
        lock(&self.state).notice = None;
    }

    pub fn tooltip(&self) -> String {
        let state = lock(&self.state);
        if state.needs_login {
            return "Guardião SecondBrain: precisa entrar de novo".into();
        }
        let rows = state.usage();
        tooltip(rows.iter().map(|row| (row.category.as_str(), row.used_seconds, row.quota_minutes)))
    }

    /// Se a janela do herói deve existir agora. "Só no foco" ainda o deixa comemorar o fim.
    pub fn companion_wanted(&self, now: u64) -> bool {
        let state = lock(&self.state);
        let settings = &state.settings;
        let focusing = state.sync.focus.as_ref().is_some_and(|phase| now < phase.ends_at);
        settings.companion && (!settings.companion_focus_only || focusing || state.companion.celebrating(now))
    }

    pub fn companion(&self, now: u64) -> companion::View {
        let state = lock(&self.state);
        state.companion.view(state.sync.focus.as_ref(), state.settings.companion_moods, now)
    }

    pub fn set_companion(&self, on: bool, focus_only: bool, moods: bool) {
        let mut state = lock(&self.state);
        state.settings.companion = on;
        state.settings.companion_focus_only = focus_only;
        state.settings.companion_moods = moods;
        self.store.save(SETTINGS, &state.settings);
    }

    pub fn companion_at(&self) -> Option<(i32, i32)> {
        lock(&self.state).settings.companion_at
    }

    pub fn move_companion(&self, at: (i32, i32)) {
        let mut state = lock(&self.state);
        if state.settings.companion_at != Some(at) {
            state.settings.companion_at = Some(at);
            self.store.save(SETTINGS, &state.settings);
        }
    }

    pub fn set_paused(&self, paused: bool, until_ms: Option<u64>) {
        let mut state = lock(&self.state);
        state.settings.paused = paused;
        state.settings.paused_until_ms = until_ms.filter(|_| paused);
        self.store.save(SETTINGS, &state.settings);
    }

    pub fn server(&self) -> String {
        lock(&self.state).settings.backend_url.clone()
    }

    pub fn is_paused(&self) -> bool {
        lock(&self.state).settings.paused
    }

    /// `token` vazio mantém a credencial guardada, se o servidor for o mesmo.
    pub fn set_connection(&self, url: &str, user: &str, app: &str, token: &str) -> Result<(), String> {
        let mut state = lock(&self.state);
        let settings = state.settings.with_connection(url, user, app, token)?;
        if settings.token != state.settings.token
            && !self.store.save_secret(CREDENTIAL, settings.token.as_deref())
        {
            return Err("O Windows não deixou guardar a credencial. Tente de novo.".into());
        }
        if settings.user_id != state.settings.user_id {
            // o que foi visto e as fontes são do outro usuário
            state.queue.clear();
            state.recent.clear();
            state.tracker = Tracker::default();
            state.work = Work::default();
            state.documents.clear();
            state.looked_ms = None;
            state.prompt = None;
            state.sync = SyncData::default();
            state.released = Released::default();
            state.escalation = DailyEscalation::default();
            state.warned = None;
            self.store.save(LOCK_FILE, &state.released);
            self.store.save(ESCALATION_FILE, &state.escalation);
            self.store.save(QUEUE, &state.queue);
            self.store.save(LAST_SYNC, &state.sync);
            self.store.save(DOCUMENTS, &state.documents);
        }
        state.settings = settings;
        state.last_sync_ms = None;
        state.error = None;
        state.needs_login = false;
        self.store.save(SETTINGS, &state.settings);
        drop(state);
        self.wake();
        Ok(())
    }

    /// Antes de sair: o que está aberto vai para a fila gravada em disco.
    pub fn finish(&self) {
        let mut state = lock(&self.state);
        let span = state.work.close();
        self.enqueue_work(&mut state, span);
        let parts = state.tracker.close().into_iter().collect();
        self.enqueue(&mut state, parts);
    }

    pub fn status(&self) -> Status {
        let state = lock(&self.state);
        let sources = |domain: bool| {
            let on = state.sync.categories.iter().filter(|c| c.enabled);
            on.flat_map(|c| &c.sources).filter(|s| (s.match_type == "domain") == domain).count()
        };
        Status {
            backend_url: state.settings.backend_url.clone(),
            app_url: state.settings.app_url.clone(),
            user_id: state.settings.user_id.clone(),
            paused: state.settings.paused,
            paused_until_ms: state.settings.paused_until_ms,
            companion: state.settings.companion,
            companion_focus_only: state.settings.companion_focus_only,
            companion_moods: state.settings.companion_moods,
            contract: state.sync.contract.as_ref().filter(|c| now_ms() < c.ends_at).map(|c| ContractStatus {
                active: c.holds(now_ms()),
                starts_at: c.starts_at,
                ends_at: c.ends_at,
                categories: c.categories.clone(),
            }),
            soft_phase: state.sync.soft_phase(now_ms()).map(|phase| phase.phase.clone()),
            quiet_hours: !state.sync.may_intervene(now_ms()),
            active_in_app: state.sync.active,
            connected: state.last_sync_ms.is_some() && state.error.is_none(),
            needs_login: state.needs_login,
            has_credential: state.settings.token.is_some(),
            error: state.error.clone(),
            last_sync_ms: state.last_sync_ms,
            current_category: state.tracker.current().map(|seen| seen.category.clone()),
            usage: state.usage(),
            rules: state.sync.rules.len(),
            sources: sources(false),
            domains: sources(true),
            work_links: state.sync.work_links.len(),
            documents: state.sync.documents.len(),
            missing_extension: state
                .browser
                .filter(|&browser| !state.tabs.is_alive(browser, now_ms()))
                .map(Browser::label),
            bridge_error: state.bridge_error.clone(),
            pending: state.queue.len(),
            recent: state.recent.iter().cloned().collect(),
        }
    }

    pub fn wake(&self) {
        *lock(&self.wake.0) = true;
        self.wake.1.notify_one();
    }

    /// Espera a próxima sincronização, ou menos se algo novo aconteceu.
    pub fn wait(&self) {
        let soon = self.in_contract(now_ms())
            || lock(&self.state).prompt.as_ref().is_some_and(|prompt| prompt.offer.is_some());
        let timeout = if soon { SYNC_SOON } else { SYNC_EVERY };
        let mut woken = lock(&self.wake.0);
        if !*woken {
            woken = self.wake.1.wait_timeout(woken, timeout).unwrap_or_else(PoisonError::into_inner).0;
        }
        *woken = false;
    }
}

struct Ask {
    rule: Option<Rule>,
    phase: Option<FocusPhase>,
    message: String,
    seen: Seen,
    offer: Option<Offer>,
    hard: bool,
    app_action: AppAction,
}

impl Ask {
    fn into_prompt(
        self,
        now: u64,
        window: isize,
        browser: Option<Browser>,
        host: Option<String>,
        exe: String,
    ) -> Prompt {
        Prompt {
            rule: self.rule,
            phase: self.phase,
            message: self.message,
            category: self.seen.category,
            place: self.seen.app,
            opened_ms: now,
            window,
            browser,
            host,
            exe,
            offer: self.offer,
            hard: self.hard,
            app_action: self.app_action,
        }
    }
}

/// A trava não espera os 3 s de uma visita: a fonte já foi combinada como fechada.
fn lock_ask(state: &State, cover: Cover, category: String, now: u64) -> Ask {
    let phase = lock_phase(&state.sync, &cover, now);
    let known = Some(category.as_str()).filter(|category| !category.is_empty());
    Ask {
        rule: None,
        message: reminder(&state.sync, &phase, known),
        phase: Some(phase),
        seen: Seen { category, app: cover.place },
        offer: Some(cover.offer),
        hard: true,
        app_action: AppAction::Minimize,
    }
}

/// Contrato (bloqueio duro), escalada no dia (aviso -> suave -> duro), sessão do cronômetro ou regra Se-Então.
fn next_prompt(
    state: &mut State,
    now: u64,
    seen: Seen,
    covered_by_extension: bool,
    is_fixed: bool,
    tz: i32,
    today: &str,
) -> Option<Ask> {
    let active_focus_task = state
        .sync
        .focus
        .as_ref()
        .filter(|f| now < f.ends_at && !f.is_break())
        .and_then(|f| f.task_name.clone());

    // 1. Contrato de foco (item 13): bloqueio duro imediato, ignora `allowed`, nunca bloqueia lista fixa
    if let Some(contract) =
        state.sync.contract_at(now).filter(|c| !is_fixed && c.categories.iter().any(|x| x == &seen.category))
    {
        if covered_by_extension {
            return None;
        }
        let phase =
            FocusPhase { phase: CONTRACT.into(), ends_at: contract.ends_at, task_name: active_focus_task };
        return Some(Ask {
            rule: None,
            message: reminder(&state.sync, &phase, Some(&seen.category)),
            phase: Some(phase),
            seen,
            offer: None,
            hard: true,
            app_action: contract.app_action,
        });
    }

    let escalated = (!is_fixed && state.sync.may_intervene(now))
        .then(|| state.escalation.level(&state.sync.escalation, &seen.category, today))
        .flatten();

    // 2. Escalada nível 2 (bloqueio duro): cobre imediatamente assim que o tempo liberado no suave acabou
    if escalated == Some(EscalationLevel::Hard) {
        if covered_by_extension || state.allowed.has(&seen.app, now) {
            return None;
        }
        let phase = FocusPhase {
            phase: ESCALATION_HARD.into(),
            ends_at: local_day_end_ms(now, tz),
            task_name: active_focus_task,
        };
        return Some(Ask {
            rule: None,
            message: reminder(&state.sync, &phase, Some(&seen.category)),
            phase: Some(phase),
            seen,
            offer: None,
            hard: true,
            app_action: state.sync.escalation.app_action,
        });
    }

    let visit = state.tracker.settled()?;
    let is_new = state.checked_visit != Some(visit);

    // 3. Tempo Protegido e, fora dele, o bloqueio suave de sessão do cronômetro
    let protected = state.sync.protected_phase(now).filter(|_| !is_fixed);
    if let Some(phase) = protected.or_else(|| state.sync.soft_phase(now).cloned()) {
        state.checked_visit = Some(visit);
        if covered_by_extension || state.allowed.has(&seen.app, now) {
            return None;
        }
        return Some(Ask {
            rule: None,
            message: reminder(&state.sync, &phase, Some(&seen.category)),
            phase: Some(phase),
            seen,
            offer: None,
            hard: false,
            app_action: AppAction::Minimize,
        });
    }

    // 4. Escalada nível 1 (bloqueio suave)
    if escalated == Some(EscalationLevel::Soft) {
        state.checked_visit = Some(visit);
        if covered_by_extension || state.allowed.has(&seen.app, now) {
            return None;
        }
        let phase =
            FocusPhase { phase: ESCALATION_SOFT.into(), ends_at: local_day_end_ms(now, tz), task_name: None };
        return Some(Ask {
            rule: None,
            message: reminder(&state.sync, &phase, Some(&seen.category)),
            phase: Some(phase),
            seen,
            offer: None,
            hard: false,
            app_action: AppAction::Minimize,
        });
    }

    // 5. Regra Se-Então ou Escalada nível 0 (aviso gentil)
    if !is_new && state.recheck_ms.is_none_or(|at| now < at) {
        return None;
    }
    // sem marcar a visita: se o horário começar no meio dela, a pergunta vem nessa hora
    if !state.sync.may_intervene(now) {
        return None;
    }
    state.checked_visit = Some(visit);
    state.recheck_ms = None;
    if let Some(rule) = rule_for(&state.sync, &seen.category).filter(|rule| state.quiet.allows(rule, now)) {
        return Some(Ask {
            message: message(rule),
            rule: Some(rule.clone()),
            phase: None,
            seen,
            offer: None,
            hard: false,
            app_action: AppAction::Minimize,
        });
    }
    if escalated == Some(EscalationLevel::Warn) && !state.allowed.has(&seen.app, now) {
        let phase =
            FocusPhase { phase: ESCALATION_WARN.into(), ends_at: local_day_end_ms(now, tz), task_name: None };
        return Some(Ask {
            rule: None,
            message: reminder(&state.sync, &phase, Some(&seen.category)),
            phase: Some(phase),
            seen,
            offer: None,
            hard: false,
            app_action: AppAction::Minimize,
        });
    }
    None
}

/// O herói reage à fonte que a tela da intenção acabou de cobrir.
fn show_distraction(state: &mut State, now: u64, today: &str) {
    if let Some(prompt) = &state.prompt {
        let insisting = prompt
            .phase
            .as_ref()
            .is_some_and(|phase| matches!(phase.phase.as_str(), ESCALATION_SOFT | ESCALATION_HARD));
        state.companion.distraction(&prompt.place, insisting, today, now);
    }
}

fn same_connection(a: &Settings, b: &Settings) -> bool {
    a.backend_url == b.backend_url && a.user_id == b.user_id && a.token == b.token
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        block::tests::session,
        contract::tests::contract,
        intention::tests::rule,
        lock::tests::{locked, pass},
        model::{Category, Document, Pass, Pattern, Window, WorkLink},
    };

    const WATCHING: Reply = Reply {
        state: "watching",
        leave: None,
        block: None,
        pass: None,
        again: false,
        youtube_warning: false,
    };

    fn guardian(name: &str, active: bool) -> (Guardian, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!("guardian-{name}-{}", std::process::id()));
        let store = Store::new(&dir).unwrap();
        let source = Pattern { match_type: "title".into(), pattern: "jogo secreto".into() };
        let games =
            Category { id: "games".into(), enabled: true, sources: vec![source], daily_quota_minutes: None };
        store.save(LAST_SYNC, &SyncData { active, categories: vec![games], ..Default::default() });
        // porta sem ninguém: nenhum teste fala com um backend de verdade
        store.save(SETTINGS, &Settings { backend_url: "http://127.0.0.1:9".into(), ..Default::default() });
        (Guardian::new(store), dir)
    }

    fn window() -> Option<Foreground> {
        Some(Foreground { window: 7, exe: "a.exe".into(), title: "Jogo Secreto".into(), idle_ms: 0 })
    }

    fn play(g: &Guardian, from: u64, to: u64) {
        (from..=to).for_each(|s| g.tick(s * 1000, window));
    }

    #[test]
    fn guarda_a_visita_na_fila_e_nunca_grava_o_titulo() {
        let (g, dir) = guardian("fila", true);
        play(&g, 0, 30);
        g.finish();
        g.sync();
        let status = g.status();
        assert_eq!((status.pending, status.connected, status.recent[0].seconds), (1, false, 30));
        for file in [QUEUE, "guardian.log"] {
            let text = std::fs::read_to_string(dir.join(file)).unwrap().to_lowercase();
            assert!(text.contains("games") && !text.contains("secreto"), "{file}: {text}");
        }
        assert_eq!(Guardian::new(Store::new(&dir).unwrap()).status().pending, 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_aba_da_extensao_conta_so_com_o_navegador_dela_na_frente() {
        let (g, dir) = guardian("aba", true);
        lock(&g.state).sync.categories[0].sources =
            vec![Pattern { match_type: "domain".into(), pattern: "jogo.com".into() }];
        let report = |host: &str| TabReport {
            browser: Browser::Chrome,
            host: Some(host.into()),
            focused: true,
            can_block: false,
            youtube_channel_id: None,
            youtube_handle: None,
            youtube_surface: None,
        };
        let front =
            |exe: &str| Some(Foreground { window: 7, exe: exe.into(), title: String::new(), idle_ms: 0 });
        assert_eq!(g.report_tab(report("www2.jogo.com"), 0), WATCHING);
        (0..=20).for_each(|s| g.tick(s * 1000, || front("chrome.exe")));
        (21..=40).for_each(|s| g.tick(s * 1000, || front("msedge.exe")));
        let status = g.status();
        assert_eq!((status.recent[0].app.as_str(), status.recent[0].seconds), ("jogo.com", 20));
        assert_eq!(status.missing_extension, Some("Edge"));

        g.set_paused(true, None);
        assert_eq!(g.report_tab(report("jogo.com"), 41_000).state, "paused");
        assert_eq!(lock(&g.state).tabs.host(Browser::Chrome, 41_000), None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn o_trabalho_vinculado_vai_sem_dizer_o_que_estava_na_frente() {
        let (g, dir) = guardian("trabalho", true);
        lock(&g.state).sync.work_links =
            vec![WorkLink { kind: "folder".into(), value: r"C:\segredo".into(), task_id: "t1".into() }];
        let front = |idle_ms| {
            move || {
                Some(Foreground { window: 7, exe: "code.exe".into(), title: "a - segredo".into(), idle_ms })
            }
        };
        let work = |g: &Guardian| -> Vec<WorkSpan> {
            let span = |item: &Outgoing| match item {
                Outgoing::Work(span) => Some(span.clone()),
                _ => None,
            };
            lock(&g.state).queue.iter().filter_map(span).collect()
        };
        (0..=650).for_each(|s| g.tick(s * 1000, front(0)));
        g.finish();
        assert_eq!(work(&g).len(), 1, "o período maior toma o lugar do anterior na fila");
        assert_eq!((work(&g)[0].task_id.as_str(), work(&g)[0].active_seconds), ("t1", 650));
        for file in [QUEUE, "guardian.log"] {
            let text = std::fs::read_to_string(dir.join(file)).unwrap();
            assert!(text.contains("t1") && !text.contains("segredo") && !text.contains("code"), "{text}");
        }
        assert_eq!(work(&Guardian::new(Store::new(&dir).unwrap())), work(&g), "a fila sobrevive a reabrir");

        // parado ou com o cronômetro ligado, não conta
        (2_000..=2_700).for_each(|s| g.tick(s * 1000, front(IDLE_MS)));
        lock(&g.state).sync.focus =
            Some(FocusPhase { phase: "focus".into(), ends_at: 9_000_000, task_name: None });
        (3_000..=3_700).for_each(|s| g.tick(s * 1000, front(0)));
        g.finish();
        assert_eq!(work(&g).len(), 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn a_escrita_vai_sem_dizer_qual_e_o_arquivo_e_a_pausa_recomeca_a_conta() {
        let (g, dir) = guardian("escrita", true);
        let file = dir.join("segredo.md");
        let write = |words: usize| std::fs::write(&file, "palavra ".repeat(words)).unwrap();
        lock(&g.state).sync.documents =
            vec![Document { path: file.to_str().unwrap().into(), task_id: "t1".into() }];
        // cada olhada acontece bem depois da gravação, sem esperar de verdade
        let look = |minutes: u64| g.look_at_documents(now_ms() + minutes * 60_000);
        let sent = || -> Vec<u64> {
            let words = |item: &Outgoing| match item {
                Outgoing::Writing(writing) => Some(writing.new_words),
                _ => None,
            };
            lock(&g.state).queue.iter().filter_map(words).collect()
        };
        let pause = || std::thread::sleep(std::time::Duration::from_millis(30));
        write(100);
        look(1);
        pause();
        write(150);
        look(2);
        assert!(sent().is_empty(), "ainda não é hora de olhar de novo");
        look(4);
        assert_eq!(sent(), [50]);
        pause();
        write(180);
        look(7);
        assert_eq!(sent(), [80], "o período maior toma o lugar do anterior");
        for name in [QUEUE, "guardian.log"] {
            let text = std::fs::read_to_string(dir.join(name)).unwrap();
            assert!(text.contains("t1") && !text.contains("segredo"), "{text}");
        }

        g.set_paused(true, None);
        pause();
        write(900);
        look(10);
        g.set_paused(false, None);
        look(13);
        assert_eq!(sent(), [80]);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn pausado_aqui_ou_no_app_nem_consulta_a_janela() {
        let (g, dir) = guardian("app", false);
        g.tick(1_000, || panic!("não podia olhar"));
        std::fs::remove_dir_all(dir).unwrap();

        let (g, dir) = guardian("local", true);
        play(&g, 0, 10);
        g.set_paused(true, None);
        g.tick(11_000, || panic!("não podia olhar"));
        assert_eq!(g.status().pending, 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    fn with_rule(name: &str) -> (Guardian, std::path::PathBuf) {
        let (g, dir) = guardian(name, true);
        lock(&g.state).sync.rules = vec![rule("r1", Some("games"), "show-intention")];
        (g, dir)
    }

    fn choices(g: &Guardian) -> Vec<Choice> {
        let state = lock(&g.state);
        let decision = |item: &Outgoing| match item {
            Outgoing::Decision(d) => Some(d.choice),
            _ => None,
        };
        state.queue.iter().filter_map(decision).collect()
    }

    #[test]
    fn pergunta_uma_vez_por_visita_e_deixar_passar_nao_corta_o_tempo() {
        let (g, dir) = with_rule("passar");
        play(&g, 0, 2);
        assert!(g.prompt().is_none());
        play(&g, 3, 3);
        assert_eq!(g.prompt().unwrap().message, "Ler 1 página");
        // enquanto a tela está aberta, nem olha a janela
        g.tick(4_000, || panic!("não podia olhar"));
        assert_eq!(g.choose(Choice::Pass, 63_000), Some(HandBack { window: 7, action: WindowAction::Focus }));
        play(&g, 64, 90);
        assert!(g.prompt().is_none());
        g.finish();
        // 3 s antes da tela e 27 s depois: o minuto com ela aberta não conta
        assert_eq!((g.status().recent[0].seconds, g.status().recent.len()), (30, 1));
        assert_eq!(choices(&g), [Choice::Pass]);
        assert_eq!(g.choose(Choice::Back, 91_000), None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn fora_do_horario_so_conta_o_tempo() {
        let (g, dir) = with_rule("horario");
        lock(&g.state).sync.active_windows = Some(vec![Window { starts_at: 60_000, ends_at: 90_000 }]);
        play(&g, 0, 59);
        assert!(g.prompt().is_none() && g.status().current_category.is_some());
        play(&g, 60, 60);
        assert!(g.prompt().is_some());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn pausa_com_hora_volta_sozinha() {
        let (g, dir) = guardian("pausa", true);
        g.set_paused(true, Some(10_000));
        g.tick(9_999, || panic!("não podia olhar"));
        play(&g, 10, 14);
        assert!(!g.is_paused() && g.status().current_category.is_some());
        g.set_paused(true, None);
        g.tick(u64::MAX, || panic!("não podia olhar"));
        std::fs::remove_dir_all(dir).unwrap();
    }

    fn in_session(name: &str, phase: &str) -> (Guardian, std::path::PathBuf) {
        let (g, dir) = guardian(name, true);
        lock(&g.state).sync = session(phase, 1_500_000);
        (g, dir)
    }

    #[test]
    fn no_foco_cobre_o_app_ate_a_pessoa_liberar() {
        let (g, dir) = in_session("foco", "focus");
        // o bloqueio suave foi pedido com a sessão: vale fora do horário e sem regra nenhuma
        lock(&g.state).sync.active_windows = Some(vec![]);
        let app = || Some(Foreground { window: 7, exe: "Rede.exe".into(), title: String::new(), idle_ms: 0 });
        let look = |from: u64, to: u64| (from..=to).for_each(|s| g.tick(s * 1000, app));
        look(0, 3);
        let view = g.prompt().unwrap();
        assert_eq!((view.message.as_str(), view.phase.as_deref()), ("Capítulo 3", Some("focus")));
        assert_eq!(g.choose(Choice::Back, 4_000).unwrap().action, WindowAction::Minimize);
        look(20, 23);
        assert!(g.prompt().is_some(), "voltou ao app: cobre de novo");
        g.choose(Choice::Pass, 24_000);
        look(25, 40);
        look(60, 70);
        assert!(g.prompt().is_none());

        let sent = std::fs::read_to_string(dir.join(QUEUE)).unwrap();
        assert!(sent.contains(r#""phase": "focus""#) && !sent.contains("ruleId"), "{sent}");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn liberar_um_app_nao_libera_outro_da_mesma_visita() {
        let (g, dir) = in_session("outro", "focus");
        let other = Pattern { match_type: "app".into(), pattern: "video.exe".into() };
        lock(&g.state).sync.categories[0].sources.push(other);
        let look = |exe: &str, from: u64, to: u64| {
            let front = || Some(Foreground { window: 7, exe: exe.into(), title: String::new(), idle_ms: 0 });
            (from..=to).for_each(|s| g.tick(s * 1000, front));
        };
        look("Rede.exe", 0, 3);
        g.choose(Choice::Pass, 4_000);
        look("Rede.exe", 5, 10);
        assert!(g.prompt().is_none());
        look("Video.exe", 11, 12);
        assert_eq!(g.prompt().unwrap().place, "Video.exe");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn no_foco_a_extensao_cobre_o_site_e_a_janela_nao_repete() {
        let (g, dir) = in_session("cobre", "focus");
        let report = |can_block| TabReport {
            browser: Browser::Chrome,
            host: Some("m.x.com".into()),
            focused: true,
            can_block,
            youtube_channel_id: None,
            youtube_handle: None,
            youtube_surface: None,
        };
        let front =
            || Some(Foreground { window: 7, exe: "chrome.exe".into(), title: String::new(), idle_ms: 0 });
        let block = g.report_tab(report(true), 0).block.unwrap();
        assert_eq!(block.place, "x.com");
        (0..=5).for_each(|s| g.tick(s * 1000, front));
        assert!(g.prompt().is_none());

        let choice = |choice| SiteChoice {
            place: block.place.clone(),
            category: block.category.clone(),
            phase: block.phase.clone(),
            ends_at: block.ends_at,
            choice,
        };
        assert_eq!(g.choose_site(choice(Choice::Back), 6_000).as_deref(), Some("http://localhost:8080"));
        assert!(g.report_tab(report(true), 7_000).block.is_some());
        assert_eq!(g.choose_site(choice(Choice::Pass), 8_000), None);
        assert!(g.report_tab(report(true), 9_000).block.is_none());
        assert_eq!(choices(&g), [Choice::Back, Choice::Pass]);
        std::fs::remove_dir_all(dir).unwrap();

        // extensão antiga: quem cobre é a janela
        let (g, dir) = in_session("antiga", "focus");
        assert_eq!(g.report_tab(report(false), 0), WATCHING);
        (0..=3).for_each(|s| g.tick(s * 1000, front));
        assert!(g.prompt().is_some());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn site_da_lista_sem_sessao_conhecida_pede_para_perguntar_de_novo() {
        let (g, dir) = in_session("denovo", "focus");
        lock(&g.state).sync.focus = None;
        let report = |host: &str| TabReport {
            browser: Browser::Chrome,
            host: Some(host.into()),
            focused: true,
            can_block: true,
            youtube_channel_id: None,
            youtube_handle: None,
            youtube_surface: None,
        };
        assert!(g.report_tab(report("youtube.com"), 10_000).again);
        assert!(!g.report_tab(report("estudo.com"), 10_000).again);
        lock(&g.state).last_sync_ms = Some(9_000);
        assert!(!g.report_tab(report("x.com"), 10_000).again);
        // sessão de foco já conhecida, mas velha: pode ter virado pausa
        lock(&g.state).sync = session("focus", 1_500_000);
        assert!(!g.report_tab(report("youtube.com"), 10_000).again);
        assert!(g.report_tab(report("youtube.com"), 20_000).again);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_visita_sai_na_hora_em_que_a_cota_chega_perto() {
        let (g, dir) = guardian("cota", true);
        {
            let mut state = lock(&g.state);
            state.sync.categories[0].daily_quota_minutes = Some(10.0);
            state.sync.usage.insert("games".into(), 450);
        }
        play(&g, 0, 29);
        assert_eq!((g.status().pending, g.status().usage[0].used_seconds), (0, 479));
        play(&g, 30, 40);
        // a parte de 30 s saiu ao passar dos 80%, e o resto da visita segue contando
        assert_eq!((g.status().pending, g.status().usage[0].used_seconds), (1, 490));
        assert_eq!(g.status().recent[0].seconds, 30);
        assert!(g.tooltip().ends_with("Jogos 8 de 10 min"));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn o_cartao_da_cota_some_sozinho() {
        let (g, dir) = guardian("cartao", true);
        let notice = Notice {
            title: "t".into(),
            message: "m".into(),
            category: "games".into(),
            used_minutes: 8,
            quota_minutes: 10.0,
        };
        lock(&g.state).notice = Some((notice.clone(), 5_000));
        assert_eq!(g.notice(4_999), Some(notice));
        assert_eq!(g.notice(5_000), None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn cinco_minutos_e_volto_pergunta_de_novo_na_mesma_visita() {
        let (g, dir) = with_rule("cinco");
        play(&g, 0, 3);
        g.choose(Choice::Snooze, 4_000);
        play(&g, 5, 303);
        assert!(g.prompt().is_none());
        play(&g, 304, 304);
        assert!(g.prompt().is_some());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn voltar_minimiza_o_app_e_respeita_o_intervalo_mesmo_reabrindo() {
        let (g, dir) = with_rule("voltar");
        play(&g, 0, 3);
        assert_eq!(g.choose(Choice::Back, 4_000).unwrap().action, WindowAction::Minimize);
        let rules = lock(&g.state).sync.rules.clone();
        let g = Guardian::new(Store::new(&dir).unwrap());
        lock(&g.state).sync.rules = rules;
        assert_eq!(choices(&g), [Choice::Back]);
        play(&g, 100, 110);
        assert!(g.prompt().is_none());
        play(&g, 4_000, 4_003);
        assert!(g.prompt().is_some());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn voltar_num_site_pede_a_extensao_uma_vez_so() {
        let (g, dir) = with_rule("site");
        lock(&g.state).sync.categories[0].sources =
            vec![Pattern { match_type: "domain".into(), pattern: "jogo.com".into() }];
        let report = |host: &str, focused| TabReport {
            browser: Browser::Chrome,
            host: Some(host.into()),
            focused,
            can_block: false,
            youtube_channel_id: None,
            youtube_handle: None,
            youtube_surface: None,
        };
        let front =
            || Some(Foreground { window: 7, exe: "chrome.exe".into(), title: String::new(), idle_ms: 0 });
        g.report_tab(report("jogo.com", true), 0);
        (0..=3).for_each(|s| g.tick(s * 1000, front));
        assert_eq!(g.choose(Choice::Back, 4_000), Some(HandBack { window: 7, action: WindowAction::Focus }));
        assert_eq!(g.report_tab(report("jogo.com", false), 4_100), WATCHING);
        assert_eq!(g.report_tab(report("estudo.com", true), 4_200), WATCHING);
        let reply = g.report_tab(report("jogo.com", true), 4_300);
        assert_eq!(reply.leave.as_deref(), Some("http://localhost:8080"));
        assert_eq!(g.report_tab(report("jogo.com", true), 4_400), WATCHING);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn sem_resposta_ou_pausado_a_tela_sai() {
        let (g, dir) = with_rule("some");
        play(&g, 0, 3);
        g.tick(3_000 + TIMEOUT_MS, || panic!("não podia olhar"));
        assert!(g.prompt().is_none());
        assert_eq!(choices(&g), [Choice::Dismiss]);
        play(&g, 4_000, 4_003);
        assert!(g.prompt().is_some());
        g.set_paused(true, None);
        g.tick(4_004_000, || panic!("não podia olhar"));
        assert!(g.prompt().is_none());
        assert_eq!(choices(&g).len(), 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    fn in_contract(name: &str) -> (Guardian, std::path::PathBuf) {
        let (g, dir) = guardian(name, true);
        lock(&g.state).sync.contract = Some(contract(0, 3_600_000));
        (g, dir)
    }

    fn events(g: &Guardian) -> Vec<String> {
        let kind = |item: &Outgoing| match item {
            Outgoing::Contract(event) => Some(event.kind.clone()),
            _ => None,
        };
        lock(&g.state).queue.iter().filter_map(kind).collect()
    }

    #[test]
    fn o_contrato_faz_bloqueio_duro_sem_bypass_e_respeita_acao_e_lista_fixa() {
        let (g, dir) = in_contract("contrato");
        g.tick(1_000, window);
        let view = g.prompt().unwrap();
        assert_eq!((view.phase.as_deref(), view.hard), (Some(CONTRACT), true));
        // nenhuma escolha libera a fonte no contrato (item 13)
        for (s, choice) in [(2, Choice::Pass), (4, Choice::Snooze), (6, Choice::Dismiss), (8, Choice::Back)] {
            assert_eq!(g.choose(choice, s * 1_000).unwrap().action, WindowAction::Minimize);
            g.tick((s + 1) * 1_000, window);
            assert!(g.prompt().is_some(), "{choice:?} não pode abrir fonte sob contrato");
        }
        // escolhendo pedir fechamento normal (`WM_CLOSE`), devolve `WindowAction::Close`
        lock(&g.state).sync.contract.as_mut().unwrap().app_action = AppAction::Close;
        g.choose(Choice::Back, 10_000);
        g.tick(11_000, window);
        assert_eq!(g.choose(Choice::Back, 12_000).unwrap().action, WindowAction::Close);
        std::fs::remove_dir_all(dir).unwrap();

        let (g, dir) = in_contract("fixa");
        lock(&g.state).sync.fixed_allowlist =
            vec![Pattern { match_type: "app".into(), pattern: "a.exe".into() }];
        play(&g, 0, 30);
        assert!(g.prompt().is_none());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn escalada_no_dia_endurece_aviso_suave_duro_libera_na_emergencia_e_volta_amanha() {
        // 2026-12-28 12:00 UTC: garante dia local bem distante do epoch 0 em qualquer fuso
        const BASE: u64 = 1_798_459_200_000;
        let (g, dir) = guardian("escalada", true);
        {
            let mut state = lock(&g.state);
            state.sync.escalation.enabled = true;
            state.sync.escalation.app_action = AppAction::Close;
        }
        // 1ª vez: aviso (não é duro)
        (0..=3).for_each(|s| g.tick(BASE + s * 1_000, window));
        let warn = g.prompt().unwrap();
        assert_eq!((warn.phase.as_deref(), warn.hard), (Some(ESCALATION_WARN), false));
        assert_eq!(g.choose(Choice::Pass, BASE + 4_000).unwrap().action, WindowAction::Focus);

        // 2ª vez (após passar o intervalo de 15 min): bloqueio suave
        let after_first = BASE + 4_000 + crate::escalation::ESCALATION_PASS_MS;
        (0..=3).for_each(|s| g.tick(after_first + s * 1_000, window));
        let soft = g.prompt().unwrap();
        assert_eq!((soft.phase.as_deref(), soft.hard), (Some(ESCALATION_SOFT), false));
        g.choose(Choice::Snooze, after_first + 4_000);

        // 3ª vez (após 5 min): bloqueio duro com `WM_CLOSE`, sem bypass
        let after_second = after_first + 4_000 + SNOOZE_MS;
        g.tick(after_second, window);
        let hard = g.prompt().unwrap();
        assert_eq!((hard.phase.as_deref(), hard.hard), (Some(ESCALATION_HARD), true));
        assert!(g.is_escalated_hard(after_second));
        assert_eq!(g.choose(Choice::Pass, after_second + 1_000).unwrap().action, WindowAction::Close);
        g.tick(after_second + 2_000, window);
        assert!(g.prompt().is_some(), "bloqueio duro da escalada não abre com deixar passar");

        // emergência libera hoje e enfileira EscalationRelease (sem confundir com LockRelease)
        assert!(g.emergency(Some("urgência".into()), after_second + 3_000));
        assert!(!g.is_escalated_hard(after_second + 3_000) && g.prompt().is_none());
        let reopened = Guardian::new(Store::new(&dir).unwrap());
        let last = lock(&reopened.state).queue.last().cloned();
        assert!(matches!(last, Some(Outgoing::EscalationRelease(_))));

        // no dia seguinte volta ao nível de aviso
        let tomorrow = after_second + 24 * 60 * 60_000;
        (0..=3).for_each(|s| reopened.tick(tomorrow + s * 1_000, window));
        let reset = reopened.prompt().unwrap();
        assert_eq!((reset.phase.as_deref(), reset.hard), (Some(ESCALATION_WARN), false));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_emergencia_vale_na_hora_sem_rede_e_depois_de_reabrir() {
        let (g, dir) = in_contract("emergencia");
        play(&g, 0, 3);
        assert!(g.emergency(Some("  ".into()), 4_000));
        assert!(!g.emergency(None, 4_000) && !g.in_contract(4_000) && g.prompt().is_none());
        play(&g, 5, 60);
        assert!(g.prompt().is_none());
        let sent = std::fs::read_to_string(dir.join(QUEUE)).unwrap();
        assert!(sent.contains(r#""kind": "emergency""#) && !sent.contains("reason"), "{sent}");

        // o backend ainda não sabe e manda o mesmo contrato de volta
        let g = Guardian::new(Store::new(&dir).unwrap());
        let state = lock(&g.state);
        assert!(state.watcher.is_ended("c1") && state.sync.contract.is_none());
        drop(state);
        assert_eq!(events(&g), ["emergency"]);
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// O programa e o site trancados, com o relógio do teste dentro da janela.
    fn in_lock(name: &str, passes: Vec<Pass>) -> (Guardian, std::path::PathBuf) {
        let (g, dir) = guardian(name, true);
        lock(&g.state).sync.lock = locked(passes).lock;
        (g, dir)
    }

    fn reader() -> Option<Foreground> {
        Some(Foreground { window: 7, exe: "Leitor.exe".into(), title: String::new(), idle_ms: 0 })
    }

    #[test]
    fn a_trava_cobre_na_hora_e_nenhuma_resposta_abre() {
        let (g, dir) = in_lock("trava", vec![]);
        g.tick(1_000, reader);
        let view = g.prompt().unwrap();
        assert_eq!((view.phase.as_deref(), view.place.as_str()), (Some(LOCK), "leitor.exe"));
        assert_eq!(view.message, "Capítulo 3");
        assert_eq!(view.offer.unwrap().free_reward_id.as_deref(), Some("r1"));
        for (s, choice) in [(2, Choice::Dismiss), (4, Choice::Pass), (6, Choice::Snooze), (8, Choice::Back)] {
            assert_eq!(g.choose(choice, s * 1_000).unwrap().action, WindowAction::Minimize);
            g.tick((s + 1) * 1_000, reader);
            assert!(g.prompt().is_some(), "{choice:?} não pode abrir a fonte");
        }
        assert!(choices(&g).is_empty() && g.status().pending == 0, "a tela da trava não conta nada ao app");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn o_passe_abre_avisa_perto_do_fim_e_a_fonte_volta_a_se_cobrir() {
        let end = 30 * 60_000;
        let (g, dir) = in_lock("passe", vec![pass("p1", Some(end))]);
        {
            // com a fonte numa categoria e uma regra para ela, o passe pago ainda ganha da pergunta
            let mut state = lock(&g.state);
            state.sync.rules = vec![rule("r1", None, "show-intention")];
            let app = Pattern { match_type: "app".into(), pattern: "leitor.exe".into() };
            state.sync.categories[0].sources.push(app);
        }
        for now in (1_000..end).step_by(1_000) {
            g.tick(now, reader);
            assert!(g.prompt().is_none());
            assert_eq!(g.notice(now).is_some(), (end - 300_000..end - 288_000).contains(&now), "{now}");
        }
        g.tick(end, reader);
        assert!(g.prompt().is_some());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn um_passe_vindo_do_app_fecha_a_tela() {
        let (g, dir) = in_lock("veio", vec![pass("p1", None)]);
        g.tick(1_000, reader);
        assert_eq!(g.release_prompt(1_500), None);
        assert_eq!(g.prompt().unwrap().offer.unwrap().passes.len(), 1);
        lock(&g.state).sync.lock = locked(vec![pass("p1", Some(600_000))]).lock;
        g.tick(2_000, reader);
        assert!(g.prompt().is_none());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn o_site_trancado_fica_coberto_e_a_pagina_pergunta_de_novo() {
        let (g, dir) = in_lock("site-trancado", vec![]);
        let report = || TabReport {
            browser: Browser::Chrome,
            host: Some("manga.com".into()),
            focused: true,
            can_block: true,
            youtube_channel_id: None,
            youtube_handle: None,
            youtube_surface: None,
        };
        let reply = g.report_tab(report(), 1_000);
        let block = reply.block.unwrap();
        assert_eq!((block.phase.as_str(), reply.again), (LOCK, false));
        // "deixar passar" forjado não abre
        let forged = SiteChoice {
            place: block.place.clone(),
            category: None,
            phase: block.phase.clone(),
            ends_at: block.ends_at,
            choice: Choice::Pass,
        };
        assert_eq!(g.choose_site(forged, 1_500), None);
        assert!(g.look_at_site(Browser::Chrome, "manga.com", None, None, None, 2_000).is_some());
        assert!(g.look_at_site(Browser::Chrome, "estudo.com", None, None, None, 2_000).is_none());

        lock(&g.state).sync.lock = locked(vec![pass("p1", Some(600_000))]).lock;
        assert!(g.look_at_site(Browser::Chrome, "manga.com", None, None, None, 3_000).is_none());
        let reply = g.report_tab(report(), 3_000);
        assert_eq!(reply.pass.map(|pass| pass.until), Some(600_000));
        // o foco pode ter começado agora no app, e ele ganha do passe
        assert!(reply.block.is_none() && reply.again);
        g.set_paused(true, None);
        assert!(g.report_tab(report(), 700_000).block.is_none(), "pausado, nada é coberto");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_emergencia_abre_as_fontes_sem_rede_e_depois_de_reabrir() {
        let (g, dir) = in_lock("abre", vec![]);
        lock(&g.state).sync.contract = Some(contract(0, 3_600_000));
        g.tick(1_000, reader);
        assert!(g.is_locked(1_000) && g.emergency(Some(" visita ".into()), 2_000));
        assert!(!g.is_locked(2_000) && !g.in_contract(2_000) && g.prompt().is_none());
        assert!(!g.emergency(None, 3_000));
        g.tick(3_000, reader);
        assert!(g.prompt().is_none());

        // a fila volta do disco igual, e a trava que o backend ainda mandar para hoje não vale
        let g = Guardian::new(Store::new(&dir).unwrap());
        let state = lock(&g.state);
        let Some(Outgoing::Release(release)) = state.queue.last().cloned() else { panic!() };
        assert_eq!((release.reason.as_deref(), release.occurred_at), (Some("visita"), iso_utc(2_000)));
        assert_eq!(state.queue.len(), 2);
        let mut again = locked(vec![]).lock.unwrap();
        state.released.apply(&mut again);
        assert!(again.windows.is_empty());
        drop(state);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn sair_ou_pausar_no_contrato_fica_registrado_e_continua_possivel() {
        let (g, dir) = in_contract("quebra");
        g.pulse(Pulse { now: 1_000, uptime: 1_000, awake: 1_000, session: 1 });
        g.set_paused(true, None);
        (1..=100).for_each(|s| g.tick(s * 1000, || panic!("não podia olhar")));
        assert_eq!(events(&g), ["paused"]);
        g.quit(101_000);
        assert_eq!(events(&g), ["paused", "client-closed"]);
        let g = Guardian::new(Store::new(&dir).unwrap());
        g.pulse(Pulse { now: 900_000, uptime: 900_000, awake: 900_000, session: 1 });
        assert_eq!(events(&g).len(), 2, "sair pelo menu não conta duas vezes");
        std::fs::remove_dir_all(dir).unwrap();

        let (g, dir) = guardian("semcontrato", true);
        g.quit(1_000);
        assert!(events(&g).is_empty());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn trocar_de_usuario_nao_leva_a_fila_do_outro() {
        let (g, dir) = guardian("troca", true);
        play(&g, 0, 10);
        g.finish();
        g.set_connection("http://127.0.0.1:9", "default-user", "http://a", "").unwrap();
        assert_eq!(g.status().pending, 1);
        g.set_connection("http://127.0.0.1:9", "outra", "http://a", "").unwrap();
        assert_eq!((g.status().pending, g.status().active_in_app), (0, false));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn o_aviso_de_entrar_aparece_mesmo_sem_nada_ativo() {
        let (g, dir) = guardian("primeira", false);
        let (url, server) = answers(&["401 Unauthorized"]);
        g.set_connection(&url, "default-user", "http://a", "").unwrap();
        g.sync();
        g.tick(now_ms(), window);
        assert!(g.notice(now_ms()).is_some_and(|notice| notice.title.contains("entrar")));
        server.join().unwrap();
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// Responde cada pedido com o próximo status e devolve os cabeçalhos recebidos.
    fn answers(statuses: &'static [&'static str]) -> (String, std::thread::JoinHandle<Vec<String>>) {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let handle = std::thread::spawn(move || {
            let mut seen = Vec::new();
            for status in statuses {
                let (mut socket, _) = listener.accept().unwrap();
                let (mut request, mut buffer) = (String::new(), [0; 4096]);
                while !(request.starts_with("GET") && request.contains("\r\n\r\n") || request.ends_with('}'))
                {
                    let n = socket.read(&mut buffer).unwrap();
                    request.push_str(&String::from_utf8_lossy(&buffer[..n]));
                }
                let body = serde_json::to_string(&SyncData { active: true, ..Default::default() }).unwrap();
                let head =
                    format!("HTTP/1.1 {status}\r\nContent-Type: application/json\r\nConnection: close");
                let reply = format!("{head}\r\nContent-Length: {}\r\n\r\n{body}", body.len());
                socket.write_all(reply.as_bytes()).unwrap();
                seen.push(request.to_lowercase());
            }
            seen
        });
        (url, handle)
    }

    #[cfg(windows)]
    #[test]
    fn credencial_vencida_guarda_a_fila_avisa_uma_vez_e_entrega_depois() {
        let (g, dir) = guardian("credencial", true);
        play(&g, 0, 10);
        g.finish();
        let old = "sbg_velha_aaaaaaaaaaaaaaaa";
        let new = "sbg_nova_bbbbbbbbbbbbbbbbb";
        // a leitura passa e o envio é recusado; depois a leitura também; com a credencial nova, tudo passa
        let (url, server) =
            answers(&["200 OK", "401 Unauthorized", "401 Unauthorized", "200 OK", "201 Created"]);
        g.set_connection(&url, "default-user", "http://a", old).unwrap();

        g.sync();
        assert_eq!((g.status().pending, g.status().needs_login), (1, true));
        assert!(g.tooltip().contains("entrar de novo"));
        assert!(g.notice(now_ms()).is_some());
        g.dismiss_notice();
        g.sync();
        assert!(g.notice(now_ms()).is_none(), "o cartão aparece uma vez só");
        assert_eq!(g.status().pending, 1);

        g.set_connection(&url, "default-user", "http://a", new).unwrap();
        g.sync();
        assert_eq!((g.status().pending, g.status().needs_login), (0, false));
        let seen = server.join().unwrap();
        assert!(seen[1].contains(old) && seen[4].contains(new));

        // sobrevive a reabrir, e não aparece em nenhum arquivo
        assert!(Guardian::new(Store::new(&dir).unwrap()).status().has_credential);
        for file in std::fs::read_dir(&dir).unwrap() {
            let bytes = std::fs::read(file.unwrap().path()).unwrap();
            assert!(!String::from_utf8_lossy(&bytes).contains("sbg_"));
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
