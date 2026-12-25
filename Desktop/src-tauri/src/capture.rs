//! Captura rápida (Fase 17B, item 13, ADR-040): uma tecla abre uma linha, e o texto vai para a Descarga.
//! Tem chave própria, que só cria itens lá, e não depende da credencial nem da fila do Guardião.

use std::{
    sync::{Condvar, Mutex, PoisonError},
    time::Duration,
};

use serde::{Deserialize, Serialize};

use crate::{
    backend::{Backend, Delivery, Failure},
    store::{is_safe, Store, INSECURE},
    visits::iso_utc,
};

const KEY: &str = "capture-key.bin";
/// Cifrada: é o que a pessoa escreveu, não um registro de uso.
const WAITING: &str = "capture-queue.bin";
/// O limite da Descarga.
const MAX_CHARS: usize = 500;
const RETRY_EVERY: Duration = Duration::from_secs(30);
const KEY_PREFIX: &str = "sbc_";
const KEY_LEN: usize = 47;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Thought {
    text: String,
    /// O backend não guarda duas vezes o mesmo id: reenviar é seguro.
    client_id: String,
    captured_at: String,
}

/// A chave só vale para o servidor em que foi criada: trocar o endereço não a manda para outro lugar.
#[derive(Clone, Serialize, Deserialize)]
struct Key {
    server: String,
    token: String,
}

#[derive(Default)]
struct State {
    key: Option<Key>,
    waiting: Vec<Thought>,
    error: Option<String>,
    shortcut_taken: bool,
    serial: u32,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureStatus {
    has_key: bool,
    pending: usize,
    error: Option<String>,
    shortcut_taken: bool,
}

pub struct Capture {
    state: Mutex<State>,
    store: Store,
    backend: Backend,
    wake: (Mutex<bool>, Condvar),
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Capture {
    pub fn new(store: Store) -> Self {
        let state = State {
            key: store.load_secret(KEY).and_then(|text| serde_json::from_str(&text).ok()),
            waiting: store
                .load_secret(WAITING)
                .and_then(|text| serde_json::from_str(&text).ok())
                .unwrap_or_default(),
            ..Default::default()
        };
        Self { state: Mutex::new(state), store, backend: Backend::default(), wake: Default::default() }
    }

    pub fn status(&self, server: &str) -> CaptureStatus {
        let state = lock(&self.state);
        CaptureStatus {
            has_key: state.key.as_ref().is_some_and(|key| key.server == server),
            pending: state.waiting.len(),
            error: state.error.clone(),
            shortcut_taken: state.shortcut_taken,
        }
    }

    pub fn has_any_key(&self) -> bool {
        lock(&self.state).key.is_some()
    }

    pub fn set_shortcut_taken(&self, taken: bool) {
        lock(&self.state).shortcut_taken = taken;
    }

    pub fn set_key(&self, server: &str, token: &str) -> Result<(), String> {
        let token = token.trim();
        let valid = token.starts_with(KEY_PREFIX)
            && token.len() == KEY_LEN
            && token.chars().all(|c| c.is_ascii_alphanumeric() || "-_".contains(c));
        if !valid {
            return Err("Esta não é uma chave de Captura rápida. Copie de novo no SecondBrain.".into());
        }
        if !is_safe(server) {
            return Err(INSECURE.into());
        }
        let key = Key { server: server.into(), token: token.into() };
        let mut state = lock(&self.state);
        if !self.keep(KEY, &key) {
            return Err("O Windows não deixou guardar a chave. Tente de novo.".into());
        }
        state.key = Some(key);
        state.error = None;
        drop(state);
        self.wake();
        Ok(())
    }

    /// Só dá certo depois de gravado: a janela fecha em seguida, e o texto não pode se perder.
    pub fn add(&self, text: &str, now: u64) -> Result<(), String> {
        let text = text.trim();
        if text.is_empty() {
            return Err("Escreva alguma coisa.".into());
        }
        if text.chars().count() > MAX_CHARS {
            return Err(format!("São no máximo {MAX_CHARS} letras."));
        }
        let mut state = lock(&self.state);
        state.serial += 1;
        let client_id = format!("pc-{}-{now}-{}", std::process::id(), state.serial);
        state.waiting.push(Thought { text: text.into(), client_id, captured_at: iso_utc(now) });
        if !self.keep(WAITING, &state.waiting) {
            state.waiting.pop();
            return Err("Não consegui guardar neste computador. Copie o texto e tente de novo.".into());
        }
        drop(state);
        self.wake();
        Ok(())
    }

    /// Manda o que espera. Só sai da fila o que o servidor aceitou: um pensamento recusado continua aqui.
    pub fn send(&self, server: &str) {
        let (key, waiting) = {
            let state = lock(&self.state);
            let Some(key) = state.key.clone().filter(|key| key.server == server) else { return };
            (key, state.waiting.clone())
        };
        let mut error = None;
        for thought in waiting {
            match self.backend.send_thought(&key.server, &key.token, &thought) {
                Delivery::Done(_) => {
                    let mut state = lock(&self.state);
                    state.waiting.retain(|one| one.client_id != thought.client_id);
                    self.keep(WAITING, &state.waiting);
                }
                Delivery::Refused(code) => error = Some(format!("O servidor respondeu {code}.")),
                Delivery::Retry(failure) => {
                    error = Some(match failure {
                        Failure::NeedsLogin => "A chave não vale mais. Crie outra no SecondBrain.".into(),
                        Failure::Other(why) => format!("Ainda não enviei: {why}."),
                    });
                    break;
                }
            }
        }
        lock(&self.state).error = error;
    }

    pub fn wait(&self) {
        let mut woken = lock(&self.wake.0);
        if !*woken {
            woken = self.wake.1.wait_timeout(woken, RETRY_EVERY).unwrap_or_else(PoisonError::into_inner).0;
        }
        *woken = false;
    }

    fn wake(&self) {
        *lock(&self.wake.0) = true;
        self.wake.1.notify_one();
    }

    fn keep<T: Serialize>(&self, name: &str, value: &T) -> bool {
        serde_json::to_string(value).is_ok_and(|text| self.store.save_secret(name, Some(&text)))
    }
}

/// Ctrl+Alt+D, em qualquer programa. Prende a thread que chamou; devolve `false` se outro programa já usa a tecla.
#[cfg(windows)]
pub fn listen(on_press: impl Fn()) -> bool {
    use windows_sys::Win32::UI::{
        Input::KeyboardAndMouse::{RegisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT},
        WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY},
    };
    const D: u32 = b'D' as u32;
    // SAFETY: sem janela, o aviso vem para a fila desta thread, e `message` vive até o fim do laço.
    unsafe {
        if RegisterHotKey(std::ptr::null_mut(), 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, D) == 0 {
            return false;
        }
        let mut message: MSG = std::mem::zeroed();
        while GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) > 0 {
            if message.message == WM_HOTKEY {
                on_press();
            }
        }
    }
    true
}

#[cfg(not(windows))]
pub fn listen(_on_press: impl Fn()) -> bool {
    false
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::{
        fs,
        io::{Read, Write},
        net::TcpListener,
        path::PathBuf,
        thread::JoinHandle,
    };

    const TOKEN: &str = "sbc_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";

    fn dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("guardian-capture-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    /// Responde a um pedido por item de `statuses` e devolve os pedidos.
    fn serve(statuses: &'static [&'static str]) -> (String, JoinHandle<Vec<String>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let server = format!("http://{}", listener.local_addr().unwrap());
        let handle = std::thread::spawn(move || {
            let mut seen = Vec::new();
            for status in statuses {
                let (mut socket, _) = listener.accept().unwrap();
                let (mut request, mut buffer) = (String::new(), [0; 4096]);
                while !request.ends_with('}') {
                    let n = socket.read(&mut buffer).unwrap();
                    request.push_str(&String::from_utf8_lossy(&buffer[..n]));
                }
                let reply = format!("HTTP/1.1 {status}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                socket.write_all(reply.as_bytes()).unwrap();
                seen.push(request);
            }
            seen
        });
        (server, handle)
    }

    #[test]
    fn guarda_cifrado_manda_com_a_chave_propria_e_esvazia_a_fila() {
        let dir = dir("envio");
        let capture = Capture::new(Store::new(&dir).unwrap());
        capture.add("  Comprar pilhas ", 1_766_000_000_000).unwrap();
        assert!(capture.add("   ", 1).is_err() && capture.add(&"é".repeat(501), 1).is_err());
        for file in fs::read_dir(&dir).unwrap() {
            let bytes = fs::read(file.unwrap().path()).unwrap();
            assert!(!bytes.windows(6).any(|part| part == b"pilhas"));
        }

        // fechado e aberto de novo, o texto continua esperando
        let capture = Capture::new(Store::new(&dir).unwrap());
        assert_eq!(capture.status("x").pending, 1);
        let (server, requests) = serve(&["204 No Content"]);
        capture.send(&server);
        assert_eq!(capture.status(&server).pending, 1, "sem chave, nada sai");
        capture.set_key(&server, TOKEN).unwrap();
        capture.send(&server);
        let request = requests.join().unwrap().remove(0);
        assert!(request.starts_with("POST /outside/brain-dump "), "{request}");
        assert!(request.contains(&format!("Bearer {TOKEN}")));
        assert!(request.contains(r#""Comprar pilhas""#) && request.contains(r#""2025-12-17T"#));
        let done = CaptureStatus { has_key: true, pending: 0, error: None, shortcut_taken: false };
        assert_eq!(capture.status(&server), done);
        assert_eq!(Capture::new(Store::new(&dir).unwrap()).status(&server), done);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn recusado_ou_sem_chave_valida_o_texto_nao_se_perde() {
        let dir = dir("recusa");
        let capture = Capture::new(Store::new(&dir).unwrap());
        let (server, requests) = serve(&["404 Not Found", "204 No Content", "401 Unauthorized"]);
        capture.set_key(&server, TOKEN).unwrap();
        capture.add("um", 1).unwrap();
        capture.add("dois", 1).unwrap();
        capture.send(&server);
        // o segundo passou, mesmo com o primeiro recusado
        assert_eq!(capture.status(&server).pending, 1);
        assert_eq!(capture.status(&server).error.as_deref(), Some("O servidor respondeu 404."));
        capture.send(&server);
        assert_eq!(capture.status(&server).pending, 1);
        assert!(capture.status(&server).error.unwrap().contains("não vale mais"));
        requests.join().unwrap();
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_chave_e_so_a_de_captura_e_so_do_servidor_dela() {
        let dir = dir("chave");
        let capture = Capture::new(Store::new(&dir).unwrap());
        for bad in ["", "sbc_curta", &TOKEN.replace("sbc_", "sbm_"), &format!("{TOKEN}\r\nX")] {
            assert!(capture.set_key("https://a", bad).is_err(), "{bad}");
        }
        assert!(capture.set_key("http://192.0.2.1", TOKEN).is_err());
        capture.set_key("https://a", TOKEN).unwrap();
        assert!(capture.status("https://a").has_key && !capture.status("https://b").has_key);
        fs::remove_dir_all(dir).unwrap();
    }
}
