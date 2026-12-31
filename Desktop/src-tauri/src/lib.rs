//! Guardião do OS (Fase 13): mora na bandeja, vê quando uma fonte de dopamina está na frente e avisa o backend.

mod agent;
mod autostart;
mod backend;
mod block;
mod bridge;
mod capture;
mod clock;
mod companion;
mod contract;
mod documents;
mod escalation;
mod foreground;
mod intention;
mod lock;
mod matcher;
mod model;
mod quota;
mod secret;
mod store;
mod visits;
mod work;

use std::{path::PathBuf, sync::Arc, thread, time::Duration};

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, RunEvent, State, WebviewWindowBuilder, WindowEvent, Wry,
};

use agent::{Guardian, Status};
use autostart::Autostart;
use capture::{Capture, CaptureStatus};
use clock::{now_ms, pulse};
use intention::{Choice, PromptView};
use lock::PassAsk;
use model::Notice;
use store::Store;

const MAIN: &str = "main";
const INTENTION: &str = "intention";
const NOTICE: &str = "notice";
const CAPTURE: &str = "capture";
const COMPANION: &str = "companion";
/// Distância do cartão da cota até a borda da tela.
const NOTICE_MARGIN: f64 = 16.0;
const END_CONTRACT: &str = "Emergência: encerrar o contrato";
const OPEN_ALL: &str = "Emergência: abrir as fontes até o fim do dia";
const RELEASE_ESCALATION: &str = "Emergência: liberar a escalada até amanhã";
/// Sem a chave, o atalho não é tomado de outros programas.
const KEY_CHECK_EVERY: Duration = Duration::from_secs(2);
const LOOK_EVERY: Duration = Duration::from_secs(1);
/// Pasta de dados alternativa, para testar sem tocar nos dados de uso nem no Guardião que já está aberto.
const DIR_ENV: &str = "SECONDBRAIN_GUARDIAN_DIR";
/// Só vale junto com a pasta de teste.
const PORT_ENV: &str = "SECONDBRAIN_GUARDIAN_PORT";

fn test_dir() -> Option<PathBuf> {
    std::env::var_os(DIR_ENV).map(PathBuf::from)
}

/// O menu da bandeja, que muda com um contrato ou a trava das fontes valendo.
struct Tray {
    pause: CheckMenuItem<Wry>,
    hour: MenuItem<Wry>,
    emergency: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

impl Tray {
    /// Quem escolhe precisa saber antes que aquilo quebra o contrato ou deixa as fontes abertas.
    fn show_deal(&self, contract: bool, locked: bool, escalated: bool) {
        let note = match (contract, locked) {
            (true, _) => " (quebra o contrato)",
            (false, true) => " (deixa as fontes abertas)",
            (false, false) => "",
        };
        let _ = self.pause.set_text(format!("Pausar neste computador{note}"));
        let _ = self.hour.set_text(format!("Pausar por 1 hora{note}"));
        let _ = self.quit.set_text(format!("Sair{note}"));
        let label = if locked {
            OPEN_ALL
        } else if contract {
            END_CONTRACT
        } else if escalated {
            RELEASE_ESCALATION
        } else {
            END_CONTRACT
        };
        let _ = self.emergency.set_text(label);
        let _ = self.emergency.set_enabled(contract || locked || escalated);
    }
}

#[tauri::command]
fn status(guardian: State<'_, Arc<Guardian>>) -> Status {
    guardian.status()
}

#[tauri::command]
fn set_paused(paused: bool, minutes: Option<u64>, guardian: State<'_, Arc<Guardian>>, tray: State<'_, Tray>) {
    pause(&guardian, &tray, paused, minutes);
}

#[tauri::command]
fn set_connection(
    url: String,
    user: String,
    app_url: String,
    token: String,
    guardian: State<'_, Arc<Guardian>>,
) -> Result<(), String> {
    guardian.set_connection(&url, &user, &app_url, &token)
}

#[tauri::command]
fn set_companion(on: bool, focus_only: bool, moods: bool, guardian: State<'_, Arc<Guardian>>) {
    guardian.set_companion(on, focus_only, moods);
}

#[tauri::command]
fn companion_view(guardian: State<'_, Arc<Guardian>>) -> companion::View {
    guardian.companion(now_ms())
}

/// Comando próprio: a janela não precisa de nenhuma permissão do Tauri para ser arrastada.
#[tauri::command]
fn drag_companion(window: tauri::WebviewWindow) {
    if window.label() == COMPANION {
        let _ = window.start_dragging();
    }
}

#[tauri::command]
fn autostart() -> bool {
    Autostart::new(test_dir().is_some()).is_on()
}

#[tauri::command]
fn set_autostart(on: bool) -> Result<(), String> {
    Autostart::new(test_dir().is_some()).set(on)
}

#[tauri::command]
fn sync_now(guardian: State<'_, Arc<Guardian>>) {
    guardian.wake();
}

#[tauri::command]
fn intention(guardian: State<'_, Arc<Guardian>>) -> Option<PromptView> {
    guardian.prompt()
}

#[tauri::command]
fn choose(choice: Choice, app: AppHandle, guardian: State<'_, Arc<Guardian>>) {
    if let Some(back) = guardian.choose(choice, now_ms()) {
        // antes de fechar: o Windows só deixa quem está na frente passar a vez
        foreground::hand_back(back.window, back.action);
    }
    close(&app, INTENTION);
}

#[tauri::command]
fn emergency(reason: Option<String>, app: AppHandle, guardian: State<'_, Arc<Guardian>>) -> bool {
    let ended = guardian.emergency(reason, now_ms());
    if ended {
        close(&app, INTENTION);
    }
    ended
}

/// Fora da linha principal: começar um passe espera o servidor.
#[tauri::command(async)]
fn start_pass(ask: PassAsk, app: AppHandle, guardian: State<'_, Arc<Guardian>>) -> Result<(), String> {
    guardian.start_pass(&ask, now_ms())?;
    if let Some(back) = guardian.release_prompt(now_ms()) {
        foreground::hand_back(back.window, back.action);
    }
    close(&app, INTENTION);
    Ok(())
}

#[tauri::command]
fn notice(guardian: State<'_, Arc<Guardian>>) -> Option<Notice> {
    guardian.notice(now_ms())
}

#[tauri::command]
fn dismiss_notice(app: AppHandle, guardian: State<'_, Arc<Guardian>>) {
    guardian.dismiss_notice();
    close(&app, NOTICE);
}

#[tauri::command]
fn capture_status(guardian: State<'_, Arc<Guardian>>, capture: State<'_, Arc<Capture>>) -> CaptureStatus {
    capture.status(&guardian.server())
}

#[tauri::command]
fn set_capture_key(
    key: String,
    guardian: State<'_, Arc<Guardian>>,
    capture: State<'_, Arc<Capture>>,
) -> Result<(), String> {
    capture.set_key(&guardian.server(), &key)
}

#[tauri::command]
fn add_thought(text: String, app: AppHandle, capture: State<'_, Arc<Capture>>) -> Result<(), String> {
    capture.add(&text, now_ms())?;
    close(&app, CAPTURE);
    Ok(())
}

#[tauri::command]
fn close_capture(app: AppHandle) {
    close(&app, CAPTURE);
}

/// O atalho e o envio da captura, cada um na sua thread: a rede parada não segura a tecla.
fn start_capture(app: &AppHandle, guardian: Arc<Guardian>, capture: Arc<Capture>) {
    let (handle, keys) = (app.clone(), capture.clone());
    thread::spawn(move || {
        while !keys.has_any_key() {
            thread::sleep(KEY_CHECK_EVERY);
        }
        if !capture::listen(|| show(&handle, CAPTURE)) {
            keys.set_shortcut_taken(true);
        }
    });
    thread::spawn(move || loop {
        capture.send(&guardian.server());
        capture.wait();
    });
}

fn close(app: &AppHandle, label: &str) {
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.destroy();
    }
}

/// Abre ou fecha a tela da intenção conforme o que o Guardião decidiu.
fn follow_prompt(app: &AppHandle, prompt: Option<PromptView>) {
    let cover = prompt
        .as_ref()
        .is_some_and(|p| p.phase.as_deref().is_some_and(|ph| ph != escalation::ESCALATION_WARN));
    follow(app, INTENTION, prompt.is_some(), cover);
}

fn follow(app: &AppHandle, label: &'static str, wanted: bool, cover: bool) {
    match (wanted, app.get_webview_window(label).is_some()) {
        (true, false) => open(app, label, cover),
        (false, true) => close(app, label),
        _ => {}
    }
}

/// O canto de baixo, à direita, acima da barra de tarefas.
fn corner(app: &AppHandle, width: f64, height: f64) -> Option<(f64, f64)> {
    let monitor = app.primary_monitor().ok()??;
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let right = (f64::from(area.position.x) + f64::from(area.size.width)) / scale;
    let bottom = (f64::from(area.position.y) + f64::from(area.size.height)) / scale;
    Some((right - width - NOTICE_MARGIN, bottom - height - NOTICE_MARGIN))
}

/// Volta o herói para onde a pessoa o deixou, se aquele monitor ainda existe.
fn restore_place(app: &AppHandle, window: &tauri::WebviewWindow) {
    let Some((x, y)) = app.state::<Arc<Guardian>>().companion_at() else { return };
    let visible = app.available_monitors().is_ok_and(|monitors| {
        monitors.iter().any(|m| {
            let (at, size) = (m.position(), m.size());
            (at.x..at.x + size.width as i32).contains(&x) && (at.y..at.y + size.height as i32).contains(&y)
        })
    });
    if visible {
        let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

/// A janela só existe enquanto está aberta: escondida, ela tomaria o foco ao iniciar e gastaria memória.
fn show(app: &AppHandle, label: &'static str) {
    open(app, label, false);
}

/// `cover` ocupa a tela toda: é o bloqueio suave, no lugar do conteúdo.
fn open(app: &AppHandle, label: &'static str, cover: bool) {
    let app = app.clone();
    // criar janela dentro de um evento trava no Windows, por isso a thread
    thread::spawn(move || {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.unminimize();
            let _ = window.set_focus();
        } else if let Some(config) = app.config().app.windows.iter().find(|w| w.label == label) {
            let built = WebviewWindowBuilder::from_config(&app, config).and_then(|b| {
                // o cartão sobe quando o herói está no canto de baixo
                let below = match app.config().app.windows.iter().find(|w| w.label == COMPANION) {
                    Some(hero) if label == NOTICE && app.get_webview_window(COMPANION).is_some() => {
                        hero.height
                    }
                    _ => 0.0,
                };
                let place = matches!(label, NOTICE | COMPANION)
                    .then(|| corner(&app, config.width, config.height + below))
                    .flatten();
                let mut b = b.maximized(cover);
                if let Some((x, y)) = place {
                    b = b.position(x, y);
                }
                b.build()
            });
            match built {
                Ok(window) if label == COMPANION => restore_place(&app, &window),
                Ok(_) => {}
                Err(error) => eprintln!("não abriu a janela: {error}"),
            }
        }
    });
}

fn pause(guardian: &Guardian, tray: &Tray, paused: bool, minutes: Option<u64>) {
    guardian.set_paused(paused, minutes.map(|m| now_ms() + m * 60_000));
    let _ = tray.pause.set_checked(paused);
}

fn build_tray(app: &tauri::App, guardian: Arc<Guardian>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Abrir o Guardião", true, None::<&str>)?;
    let pause_item = CheckMenuItem::with_id(
        app,
        "pause",
        "Pausar neste computador",
        true,
        guardian.is_paused(),
        None::<&str>,
    )?;
    let hour = MenuItem::with_id(app, "pause-hour", "Pausar por 1 hora", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
    let emergency = MenuItem::with_id(app, "emergency", END_CONTRACT, false, None::<&str>)?;
    let note = MenuItem::with_id(app, "capture", "Anotar na Descarga (Ctrl+Alt+D)", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &note, &hour, &pause_item, &emergency, &quit])?;
    app.manage(Tray { pause: pause_item, hour, emergency, quit });

    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Guardião SecondBrain")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => show(app, MAIN),
            "capture" => show(app, CAPTURE),
            "pause" => {
                pause(&guardian, &app.state::<Tray>(), !guardian.is_paused(), None);
            }
            "pause-hour" => pause(&guardian, &app.state::<Tray>(), true, Some(60)),
            "emergency" => {
                guardian.emergency(None, now_ms());
            }
            "quit" => {
                let (app, guardian) = (app.clone(), guardian.clone());
                thread::spawn(move || {
                    let breaks = guardian.in_contract(now_ms());
                    guardian.quit(now_ms());
                    if breaks {
                        // tenta mandar agora: talvez ele não seja aberto de novo
                        guardian.sync();
                    }
                    app.exit(0);
                });
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show(tray.app_handle(), MAIN);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

pub fn run() {
    let mut builder = tauri::Builder::default();
    if test_dir().is_none() {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| show(app, MAIN)));
    }
    builder
        .invoke_handler(tauri::generate_handler![
            status,
            set_paused,
            set_companion,
            companion_view,
            drag_companion,
            set_connection,
            autostart,
            set_autostart,
            sync_now,
            intention,
            choose,
            emergency,
            start_pass,
            notice,
            dismiss_notice,
            capture_status,
            set_capture_key,
            add_thought,
            close_capture
        ])
        .setup(|app| {
            let dir = match test_dir() {
                Some(dir) => dir,
                None => app.path().app_data_dir()?,
            };
            let first_run = !dir.join("settings.json").exists();
            let store = Store::new(dir)?;
            let guardian = Arc::new(Guardian::new(store.clone()));
            app.manage(guardian.clone());
            let capture = Arc::new(Capture::new(store));
            app.manage(capture.clone());
            start_capture(app.handle(), guardian.clone(), capture);
            build_tray(app, guardian.clone())?;
            if first_run {
                show(app.handle(), MAIN);
            }

            let port =
                test_dir().and_then(|_| std::env::var(PORT_ENV).ok()?.parse().ok()).unwrap_or(bridge::PORT);
            let bridge = guardian.clone();
            thread::spawn(move || {
                if let Err(error) = bridge::serve(bridge.clone(), port) {
                    bridge.set_bridge_error(error);
                }
            });
            let watcher = guardian.clone();
            let handle = app.handle().clone();
            let mut shown = String::new();
            let mut deal = (false, false, false);
            // a posição só é lida de uma janela que já existia na volta anterior, e já foi posta no lugar
            let mut hero_was_open = false;
            thread::spawn(move || loop {
                watcher.pulse(pulse());
                watcher.tick(now_ms(), foreground::read);
                let tray = handle.state::<Tray>();
                let now = now_ms();
                let current =
                    (watcher.in_contract(now), watcher.is_locked(now), watcher.is_escalated_hard(now));
                if current != deal {
                    deal = current;
                    tray.show_deal(current.0, current.1, current.2);
                }
                let item = &tray.pause;
                if !watcher.is_paused() && item.is_checked().unwrap_or(false) {
                    // a pausa de 1 hora acabou
                    let _ = item.set_checked(false);
                }
                follow_prompt(&handle, watcher.prompt());
                follow(&handle, NOTICE, watcher.notice(now_ms()).is_some(), false);
                let hero = handle.get_webview_window(COMPANION);
                if hero_was_open {
                    if let Some(at) = hero.as_ref().and_then(|window| window.outer_position().ok()) {
                        watcher.move_companion((at.x, at.y));
                    }
                }
                hero_was_open = hero.is_some();
                follow(&handle, COMPANION, watcher.companion_wanted(now_ms()), false);
                let text = watcher.tooltip();
                if text != shown {
                    if let Some(tray) = handle.tray_by_id("main") {
                        let _ = tray.set_tooltip(Some(&text));
                    }
                    shown = text;
                }
                thread::sleep(LOOK_EVERY);
            });
            thread::spawn(move || loop {
                guardian.sync();
                guardian.wait();
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // fechar no X também é uma resposta
            if window.label() == INTENTION && matches!(event, WindowEvent::CloseRequested { .. }) {
                window.state::<Arc<Guardian>>().choose(Choice::Dismiss, now_ms());
            }
        })
        .build(tauri::generate_context!())
        .expect("o Guardião não conseguiu abrir")
        .run(|_, event| {
            // fechar a janela não encerra: quem encerra é o "Sair" da bandeja, que passa um código
            if let RunEvent::ExitRequested { code: None, api, .. } = event {
                api.prevent_exit();
            }
        });
}
