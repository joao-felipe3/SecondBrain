//! Guardião do OS (Fase 13): mora na bandeja, vê quando uma fonte de dopamina está na frente e avisa o backend.

mod agent;
mod backend;
mod bridge;
mod clock;
mod foreground;
mod matcher;
mod model;
mod store;
mod visits;

use std::{path::PathBuf, sync::Arc, thread, time::Duration};

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, RunEvent, State, WebviewWindowBuilder, Wry,
};

use agent::{Guardian, Status};
use clock::now_ms;
use store::Store;

const LOOK_EVERY: Duration = Duration::from_secs(1);
const SYNC_EVERY: Duration = Duration::from_secs(30);
/// Pasta de dados alternativa, para testar sem tocar nos dados de uso.
const DIR_ENV: &str = "SECONDBRAIN_GUARDIAN_DIR";

struct PauseItem(CheckMenuItem<Wry>);

#[tauri::command]
fn status(guardian: State<'_, Arc<Guardian>>) -> Status {
    guardian.status()
}

#[tauri::command]
fn set_paused(paused: bool, guardian: State<'_, Arc<Guardian>>, item: State<'_, PauseItem>) {
    guardian.set_paused(paused);
    let _ = item.0.set_checked(paused);
}

#[tauri::command]
fn set_connection(url: String, user: String, guardian: State<'_, Arc<Guardian>>) -> Result<(), String> {
    guardian.set_connection(&url, &user)
}

#[tauri::command]
fn sync_now(guardian: State<'_, Arc<Guardian>>) {
    guardian.wake();
}

/// A janela só existe enquanto está aberta: escondida, ela tomaria o foco ao iniciar e gastaria memória.
fn show(app: &AppHandle) {
    let app = app.clone();
    // criar janela dentro de um evento trava no Windows, por isso a thread
    thread::spawn(move || {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        } else if let Some(config) = app.config().app.windows.first() {
            let built = WebviewWindowBuilder::from_config(&app, config).and_then(|b| b.build());
            if let Err(error) = built {
                eprintln!("não abriu a janela: {error}");
            }
        }
    });
}

fn build_tray(app: &tauri::App, guardian: Arc<Guardian>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Abrir o Guardião", true, None::<&str>)?;
    let pause = CheckMenuItem::with_id(
        app,
        "pause",
        "Pausar neste computador",
        true,
        guardian.is_paused(),
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &pause, &quit])?;
    app.manage(PauseItem(pause));

    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Guardião SecondBrain")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => show(app),
            "pause" => {
                let paused = !guardian.is_paused();
                guardian.set_paused(paused);
                let _ = app.state::<PauseItem>().0.set_checked(paused);
            }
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
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .invoke_handler(tauri::generate_handler![status, set_paused, set_connection, sync_now])
        .setup(|app| {
            let dir = match std::env::var_os(DIR_ENV) {
                Some(dir) => PathBuf::from(dir),
                None => app.path().app_data_dir()?,
            };
            let first_run = !dir.join("settings.json").exists();
            let guardian = Arc::new(Guardian::new(Store::new(dir)?));
            app.manage(guardian.clone());
            build_tray(app, guardian.clone())?;
            if first_run {
                show(app.handle());
            }

            let bridge = guardian.clone();
            thread::spawn(move || {
                if let Err(error) = bridge::serve(bridge.clone()) {
                    bridge.set_bridge_error(error);
                }
            });
            let watcher = guardian.clone();
            thread::spawn(move || loop {
                watcher.tick(now_ms(), foreground::read);
                thread::sleep(LOOK_EVERY);
            });
            thread::spawn(move || loop {
                guardian.sync();
                guardian.wait(SYNC_EVERY);
            });
            Ok(())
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
