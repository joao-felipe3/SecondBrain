//! Recebe da extensão do navegador o domínio da aba ativa, só dentro deste computador.
//!
//! Qualquer site aberto consegue mandar pedidos ao `127.0.0.1`, mas não consegue falsificar o `Origin`: por isso
//! só a origem da extensão é aceita, e a recusa não conta nada a quem pediu.

use std::{collections::HashMap, io::Read, net::Ipv4Addr, sync::Arc};

use serde::{Deserialize, Serialize};
use serde_json::json;
use tiny_http::{Header, Method, Request, Response, Server};

use crate::{agent::Guardian, clock::now_ms};

/// O mesmo número está em `Extension/lib.js`.
pub const PORT: u16 = 47_615;
/// Fixo porque o `manifest.json` da extensão traz a chave pública.
const EXTENSION_ORIGIN: &str = "chrome-extension://eaoiaioieilhpeicocpmbmjjcndgofpm";
const MAX_BODY: u64 = 2_048;
/// A extensão dá sinal a cada 30 s; três faltas e ela não está mais lá.
const ALIVE_MS: u64 = 100_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Browser {
    Chrome,
    Edge,
}

impl Browser {
    pub fn from_exe(exe: &str) -> Option<Self> {
        match exe.to_lowercase().as_str() {
            "chrome.exe" => Some(Self::Chrome),
            "msedge.exe" => Some(Self::Edge),
            _ => None,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Chrome => "Chrome",
            Self::Edge => "Edge",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct TabReport {
    pub browser: Browser,
    /// `None`: página sem domínio, como uma aba nova.
    pub host: Option<String>,
    /// Com outro perfil ou outro app na frente, o aviso só diz que a extensão está viva.
    pub focused: bool,
}

/// O que a extensão deve mostrar e, depois de "voltar para a tarefa", para onde ela deve ir.
#[derive(Debug, PartialEq, Serialize)]
pub struct Reply {
    pub state: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub leave: Option<String>,
}

#[derive(Debug, Default)]
struct Tab {
    host: Option<String>,
    seen_ms: u64,
}

/// A última aba de cada navegador. Vive só na memória.
#[derive(Debug, Default)]
pub struct Tabs(HashMap<Browser, Tab>);

impl Tabs {
    pub fn report(&mut self, report: TabReport, now: u64) {
        let tab = self.0.entry(report.browser).or_default();
        tab.seen_ms = now;
        if report.focused {
            tab.host = report.host.map(|h| h.to_lowercase());
        }
    }

    /// Esquece os domínios, mas não que a extensão está instalada.
    pub fn forget_hosts(&mut self) {
        self.0.values_mut().for_each(|tab| tab.host = None);
    }

    fn alive(&self, browser: Browser, now: u64) -> Option<&Tab> {
        self.0.get(&browser).filter(|tab| now.saturating_sub(tab.seen_ms) <= ALIVE_MS)
    }

    pub fn is_alive(&self, browser: Browser, now: u64) -> bool {
        self.alive(browser, now).is_some()
    }

    pub fn host(&self, browser: Browser, now: u64) -> Option<&str> {
        self.alive(browser, now)?.host.as_deref()
    }
}

/// Decide a resposta sem tocar na rede.
fn answer(
    guardian: &Guardian,
    origin: Option<&str>,
    method: &Method,
    url: &str,
    body: &[u8],
) -> (u16, String) {
    if origin != Some(EXTENSION_ORIGIN) {
        return (403, String::new());
    }
    if *method != Method::Post || url != "/tab" {
        return (404, String::new());
    }
    match serde_json::from_slice::<TabReport>(body) {
        Ok(report) => (200, json!(guardian.report_tab(report, now_ms())).to_string()),
        Err(_) => (400, String::new()),
    }
}

fn handle(guardian: &Guardian, mut request: Request) {
    let origin = request.headers().iter().find(|h| h.field.equiv("Origin")).map(|h| h.value.to_string());
    let mut body = Vec::new();
    // sem a origem certa, nem lê o que veio
    if origin.as_deref() == Some(EXTENSION_ORIGIN)
        && request.as_reader().take(MAX_BODY).read_to_end(&mut body).is_err()
    {
        return;
    }
    let (status, text) = answer(guardian, origin.as_deref(), request.method(), request.url(), &body);
    let mut response = Response::from_string(text).with_status_code(status);
    if let Ok(header) = Header::from_bytes("Content-Type", "application/json") {
        response.add_header(header);
    }
    let _ = request.respond(response);
}

/// Atende até o programa acabar. Devolve erro se a porta já estiver em uso.
pub fn serve(guardian: Arc<Guardian>) -> Result<(), String> {
    let server = Server::http((Ipv4Addr::LOCALHOST, PORT)).map_err(|e| e.to_string())?;
    for request in server.incoming_requests() {
        handle(&guardian, request);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;

    fn report(host: &str, focused: bool) -> TabReport {
        TabReport { browser: Browser::Chrome, host: Some(host.into()), focused }
    }

    #[test]
    fn a_aba_vale_enquanto_a_extensao_da_sinal() {
        let mut tabs = Tabs::default();
        assert!(!tabs.is_alive(Browser::Chrome, 0));
        tabs.report(report("X.com", true), 1_000);
        assert_eq!(tabs.host(Browser::Chrome, 100_000), Some("x.com"));
        assert_eq!(tabs.host(Browser::Edge, 1_000), None);
        assert_eq!(tabs.host(Browser::Chrome, 102_000), None);
    }

    #[test]
    fn outro_perfil_sem_foco_nao_troca_a_aba() {
        let mut tabs = Tabs::default();
        tabs.report(report("x.com", true), 1_000);
        tabs.report(report("outro.com", false), 50_000);
        assert_eq!(tabs.host(Browser::Chrome, 140_000), Some("x.com"));
        tabs.forget_hosts();
        assert!(tabs.host(Browser::Chrome, 60_000).is_none() && tabs.is_alive(Browser::Chrome, 60_000));
    }

    #[test]
    fn so_responde_a_propria_extensao() {
        let dir = std::env::temp_dir().join(format!("guardian-bridge-{}", std::process::id()));
        let g = Guardian::new(Store::new(&dir).unwrap());
        let body = br#"{"browser":"chrome","host":"x.com","focused":true}"#;
        let ask = |origin, method: Method, url, body: &[u8]| answer(&g, origin, &method, url, body);
        for origin in [None, Some("https://x.com"), Some("chrome-extension://outra")] {
            assert_eq!(ask(origin, Method::Post, "/tab", body), (403, String::new()));
        }
        let ours = Some(EXTENSION_ORIGIN);
        assert_eq!(ask(ours, Method::Post, "/tab", body), (200, r#"{"state":"disconnected"}"#.into()));
        assert_eq!(ask(ours, Method::Get, "/tab", body).0, 404);
        assert_eq!(ask(ours, Method::Post, "/tab", b"{}").0, 400);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
