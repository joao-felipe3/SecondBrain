//! Guardião do OS (Fase 13): mora na bandeja, vê quando uma fonte de dopamina está na frente e avisa o backend.

mod agent;
mod backend;
mod block;
mod bridge;
mod clock;
mod foreground;
mod intention;
mod matcher;
mod model;
mod quota;
mod store;
mod visits;

use std::{path::PathBuf, sync::Arc, thread, time::Duration};

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, RunEvent, State, WebviewWindowBuilder, WindowEvent, Wry,
};

use agent::{Guardian, Status};
use clock::now_ms;
use intention::{Choice, PromptView};
use model::Notice;
use store::Store;

const MAIN: &str = "main";
const INTENTION: &str = "intention";
const NOTICE: &str = "notice";
/// Distância do cartão da cota até a borda da tela.
const NOTICE_MARGIN: f64 = 16.0;
const LOOK_EVERY: Duration = Duration::from_secs(1);
const SYNC_EVERY: Duration = Duration::from_secs(30);
/// Pasta de dados alternativa, para testar sem tocar nos dados de uso nem no Guardião que já está aberto.
const DIR_ENV: &str = "SECONDBRAIN_GUARDIAN_DIR";
/// Só vale junto com a pasta de teste.
const PORT_ENV: &str = "SECONDBRAIN_GUARDIAN_PORT";

fn test_dir() -> Option<PathBuf> {
    std::env::var_os(DIR_ENV).map(PathBuf::from)
}

struct PauseItem(CheckMenuItem<Wry>);

#[tauri::command]
fn status(guardian: State<'_, Arc<Guardian>>) -> Status {
    guardian.status()
}

#[tauri::command]
fn set_paused(
    paused: bool,
    minutes: Option<u64>,
    guardian: State<'_, Arc<Guardian>>,
    item: State<'_, PauseItem>,
) {
    pause(&guardian, &item, paused, minutes);
}

#[tauri::command]
fn set_connection(
    url: String,
    user: String,
    app_url: String,
    guardian: State<'_, Arc<Guardian>>,
) -> Result<(), String> {
    guardian.set_connection(&url, &user, &app_url)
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
        foreground::hand_back(back.window, back.minimize);
    }
    close(&app, INTENTION);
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

fn close(app: &AppHandle, label: &str) {
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.destroy();
    }
}

/// Abre ou fecha a tela da intenção conforme o que o Guardião decidiu.
fn follow_prompt(app: &AppHandle, prompt: Option<PromptView>) {
    let cover = prompt.as_ref().is_some_and(|p| p.phase.is_some());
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
                let place = (label == NOTICE).then(|| corner(&app, config.width, config.height)).flatten();
                let mut b = b.maximized(cover);
                if let Some((x, y)) = place {
                    b = b.position(x, y);
                }
                b.build()
            });
            if let Err(error) = built {
                eprintln!("não abriu a janela: {error}");
            }
        }
    });
}

fn pause(guardian: &Guardian, item: &PauseItem, paused: bool, minutes: Option<u64>) {
    guardian.set_paused(paused, minutes.map(|m| now_ms() + m * 60_000));
    let _ = item.0.set_checked(paused);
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
    let menu = Menu::with_items(app, &[&open, &hour, &pause_item, &quit])?;
    app.manage(PauseItem(pause_item));

    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Guardião SecondBrain")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => show(app, MAIN),
            "pause" => {
                pause(&guardian, &app.state::<PauseItem>(), !guardian.is_paused(), None);
            }
            "pause-hour" => pause(&guardian, &app.state::<PauseItem>(), true, Some(60)),
            "quit" => {
                guardian.finish();
                app.exit(0);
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
            set_connection,
            sync_now,
            intention,
            choose,
            notice,
            dismiss_notice
        ])
        .setup(|app| {
            let dir = match test_dir() {
                Some(dir) => dir,
                None => app.path().app_data_dir()?,
            };
            let first_run = !dir.join("settings.json").exists();
            let guardian = Arc::new(Guardian::new(Store::new(dir)?));
            app.manage(guardian.clone());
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
            thread::spawn(move || loop {
                watcher.tick(now_ms(), foreground::read);
                let item = &handle.state::<PauseItem>().0;
                if !watcher.is_paused() && item.is_checked().unwrap_or(false) {
                    // a pausa de 1 hora acabou
                    let _ = item.set_checked(false);
                }
                follow_prompt(&handle, watcher.prompt());
                follow(&handle, NOTICE, watcher.notice(now_ms()).is_some(), false);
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
                guardian.wait(SYNC_EVERY);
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
