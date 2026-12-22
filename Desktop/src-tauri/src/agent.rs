//! O trabalho do Guardião, sem nada de janela: observar, juntar visitas, sincronizar e enviar.

use std::{
    collections::VecDeque,
    sync::{Condvar, Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use serde::Serialize;

use crate::{
    backend::{Backend, Delivery},
    bridge::{Browser, TabReport, Tabs},
    clock::{now_ms, tz_offset_minutes},
    foreground::Foreground,
    matcher::{classify, Front},
    model::{Signal, SyncData},
    store::{Settings, Store},
    visits::{iso_utc, Part, Seen, Tracker},
};

const SETTINGS: &str = "settings.json";
const LAST_SYNC: &str = "last-sync.json";
const QUEUE: &str = "queue.json";
/// Sem o backend por muito tempo, os sinais mais velhos saem primeiro.
const MAX_QUEUE: usize = 500;
const MAX_RECENT: usize = 20;

#[derive(Default)]
struct State {
    settings: Settings,
    sync: SyncData,
    queue: Vec<Signal>,
    tracker: Tracker,
    last_sync_ms: Option<u64>,
    error: Option<String>,
    recent: VecDeque<Recent>,
    tabs: Tabs,
    /// O último navegador visto na frente, para avisar se falta a extensão nele.
    browser: Option<Browser>,
    bridge_error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recent {
    at_ms: u64,
    category: String,
    app: String,
    seconds: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    backend_url: String,
    user_id: String,
    paused: bool,
    active_in_app: bool,
    connected: bool,
    error: Option<String>,
    last_sync_ms: Option<u64>,
    current_category: Option<String>,
    rules: usize,
    sources: usize,
    domains: usize,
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
            settings: store.load(SETTINGS),
            sync: store.load(LAST_SYNC),
            queue: store.load(QUEUE),
            ..Default::default()
        };
        store.save(SETTINGS, &state.settings);
        Self { state: Mutex::new(state), store, backend: Backend::default(), wake: Default::default() }
    }

    /// Uma leitura. Pausado aqui ou no app, a janela ativa nem é consultada.
    pub fn tick(&self, now: u64, read: impl FnOnce() -> Option<Foreground>) {
        let mut guard = lock(&self.state);
        let state = &mut *guard;
        let parts: Vec<Part> = if state.settings.paused || !state.sync.active {
            state.tracker.close().into_iter().collect()
        } else {
            let seen = read().and_then(|window| {
                let browser = Browser::from_exe(&window.exe);
                state.browser = browser.or(state.browser);
                let host = browser.and_then(|b| state.tabs.host(b, now));
                classify(&state.sync, &Front { exe: &window.exe, title: &window.title, host })
                    .map(|found| Seen { category: found.category, app: found.place })
            });
            state.tracker.observe(now, seen)
        };
        self.enqueue(state, parts);
    }

    /// Aviso da extensão. Pausado, o domínio é jogado fora; a resposta diz a ela o que mostrar.
    pub fn report_tab(&self, report: TabReport, now: u64) -> &'static str {
        let mut state = lock(&self.state);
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
        reply
    }

    pub fn set_bridge_error(&self, error: String) {
        self.store.log(&format!("{} a ponte com a extensão não abriu: {error}", iso_utc(now_ms())));
        lock(&self.state).bridge_error = Some(error);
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
            state.queue.push(signal);
        }
        let extra = state.queue.len().saturating_sub(MAX_QUEUE);
        state.queue.drain(..extra);
        self.store.save(QUEUE, &state.queue);
        self.wake();
    }

    /// Busca a configuração e manda o que está na fila. A rede fica fora da trava.
    pub fn sync(&self) {
        let settings = lock(&self.state).settings.clone();
        let result = self.backend.sync(&settings);
        {
            let mut state = lock(&self.state);
            if !same_connection(&state.settings, &settings) {
                return;
            }
            match result {
                Ok(data) => {
                    if data != state.sync {
                        self.store.save(LAST_SYNC, &data);
                        state.sync = data;
                    }
                    state.last_sync_ms = Some(now_ms());
                    state.error = None;
                }
                Err(error) => {
                    state.error = Some(error);
                    return;
                }
            }
        }
        self.flush(&settings);
    }

    fn flush(&self, settings: &Settings) {
        loop {
            let Some(signal) = lock(&self.state).queue.first().cloned() else { return };
            let delivery = self.backend.send(settings, &signal);
            let mut state = lock(&self.state);
            if !same_connection(&state.settings, settings) {
                return;
            }
            match delivery {
                Delivery::Retry(error) => {
                    state.error = Some(error);
                    return;
                }
                Delivery::Refused(code) => {
                    self.store.log(&format!("{} sinal recusado ({code})", iso_utc(now_ms())));
                }
                Delivery::Done => {}
            }
            state.queue.retain(|s| s.client_event_id != signal.client_event_id);
            self.store.save(QUEUE, &state.queue);
        }
    }

    pub fn set_paused(&self, paused: bool) {
        let mut state = lock(&self.state);
        state.settings.paused = paused;
        self.store.save(SETTINGS, &state.settings);
    }

    pub fn is_paused(&self) -> bool {
        lock(&self.state).settings.paused
    }

    pub fn set_connection(&self, url: &str, user: &str) -> Result<(), String> {
        let mut state = lock(&self.state);
        let settings = state.settings.with_connection(url, user)?;
        if settings.user_id != state.settings.user_id {
            // o que foi visto e as fontes são do outro usuário
            state.queue.clear();
            state.recent.clear();
            state.tracker = Tracker::default();
            state.sync = SyncData::default();
            self.store.save(QUEUE, &state.queue);
            self.store.save(LAST_SYNC, &state.sync);
        }
        state.settings = settings;
        state.last_sync_ms = None;
        state.error = None;
        self.store.save(SETTINGS, &state.settings);
        drop(state);
        self.wake();
        Ok(())
    }

    /// Antes de sair: a visita aberta vai para a fila gravada em disco.
    pub fn finish(&self) {
        let mut state = lock(&self.state);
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
            user_id: state.settings.user_id.clone(),
            paused: state.settings.paused,
            active_in_app: state.sync.active,
            connected: state.last_sync_ms.is_some() && state.error.is_none(),
            error: state.error.clone(),
            last_sync_ms: state.last_sync_ms,
            current_category: state.tracker.current().map(|seen| seen.category.clone()),
            rules: state.sync.rules.len(),
            sources: sources(false),
            domains: sources(true),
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
    pub fn wait(&self, timeout: Duration) {
        let mut woken = lock(&self.wake.0);
        if !*woken {
            woken = self.wake.1.wait_timeout(woken, timeout).unwrap_or_else(PoisonError::into_inner).0;
        }
        *woken = false;
    }
}

fn same_connection(a: &Settings, b: &Settings) -> bool {
    a.backend_url == b.backend_url && a.user_id == b.user_id
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Category, Pattern};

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
        Some(Foreground { exe: "a.exe".into(), title: "Jogo Secreto".into() })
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
        let report =
            |host: &str| TabReport { browser: Browser::Chrome, host: Some(host.into()), focused: true };
        let front = |exe: &str| Some(Foreground { exe: exe.into(), title: String::new() });
        assert_eq!(g.report_tab(report("www2.jogo.com"), 0), "watching");
        (0..=20).for_each(|s| g.tick(s * 1000, || front("chrome.exe")));
        (21..=40).for_each(|s| g.tick(s * 1000, || front("msedge.exe")));
        let status = g.status();
        assert_eq!((status.recent[0].app.as_str(), status.recent[0].seconds), ("jogo.com", 20));
        assert_eq!(status.missing_extension, Some("Edge"));

        g.set_paused(true);
        assert_eq!(g.report_tab(report("jogo.com"), 41_000), "paused");
        assert_eq!(lock(&g.state).tabs.host(Browser::Chrome, 41_000), None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn pausado_aqui_ou_no_app_nem_consulta_a_janela() {
        let (g, dir) = guardian("app", false);
        g.tick(1_000, || panic!("não podia olhar"));
        std::fs::remove_dir_all(dir).unwrap();

        let (g, dir) = guardian("local", true);
        play(&g, 0, 10);
        g.set_paused(true);
        g.tick(11_000, || panic!("não podia olhar"));
        assert_eq!(g.status().pending, 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn trocar_de_usuario_nao_leva_a_fila_do_outro() {
        let (g, dir) = guardian("troca", true);
        play(&g, 0, 10);
        g.finish();
        g.set_connection("http://127.0.0.1:9", "default-user").unwrap();
        assert_eq!(g.status().pending, 1);
        g.set_connection("http://127.0.0.1:9", "outra").unwrap();
        assert_eq!((g.status().pending, g.status().active_in_app), (0, false));
        std::fs::remove_dir_all(dir).unwrap();
    }
}
