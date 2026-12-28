//! Recebe da extensão do navegador o domínio da aba ativa, só dentro deste computador.
//!
//! Qualquer site aberto consegue mandar pedidos ao `127.0.0.1`, mas não consegue falsificar o `Origin`: por isso
//! só a origem da extensão é aceita, e a recusa não conta nada a quem pediu.

use std::{collections::HashMap, io::Read, net::Ipv4Addr, sync::Arc};

use serde::{Deserialize, Serialize};
use serde_json::json;
use tiny_http::{Header, Method, Request, Response, Server};

use crate::{
    agent::Guardian,
    block::SiteBlock,
    clock::now_ms,
    lock::{PassAsk, Running},
};

/// O mesmo número está em `Extension/lib.js`.
pub const PORT: u16 = 47_615;
/// Fixo porque o `manifest.json` da extensão traz a chave pública.
const EXTENSION_ORIGIN: &str = "chrome-extension://eaoiaioieilhpeicocpmbmjjcndgofpm";
const MAX_BODY: u64 = 2_048;
/// Começar um passe espera o servidor.
const PASS: &str = "/pass";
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

    pub fn exe(self) -> &'static str {
        match self {
            Self::Chrome => "chrome.exe",
            Self::Edge => "msedge.exe",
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
#[serde(rename_all = "camelCase")]
pub struct TabReport {
    pub browser: Browser,
    /// `None`: página sem domínio, como uma aba nova.
    pub host: Option<String>,
    /// Com outro perfil ou outro app na frente, o aviso só diz que a extensão está viva.
    pub focused: bool,
    /// Extensão antiga não sabe cobrir o site; aí quem mostra é a janela do Guardião.
    #[serde(default)]
    pub can_block: bool,
    /// Identificador local, vindo do DOM do YouTube; nunca é sincronizado com o backend.
    #[serde(default)]
    pub youtube_channel_id: Option<String>,
    #[serde(default)]
    pub youtube_handle: Option<String>,
    #[serde(default)]
    pub youtube_surface: Option<String>,
}

/// O que a extensão deve mostrar e, depois de "voltar para a tarefa", para onde ela deve ir.
#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    pub state: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub leave: Option<String>,
    /// Cobrir a aba com a tela da intenção.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block: Option<SiteBlock>,
    /// O passe que está correndo, para o ícone mostrar o tempo que falta.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pass: Option<Running>,
    /// A sessão pode ter começado agora: pergunte de novo em instantes.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub again: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub youtube_warning: bool,
}

/// A página que cobre um site, perguntando por ele.
#[derive(Debug, Deserialize)]
struct SiteAsk {
    browser: Browser,
    host: String,
    #[serde(default)]
    youtube_channel_id: Option<String>,
    #[serde(default)]
    youtube_handle: Option<String>,
    #[serde(default)]
    youtube_surface: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
struct EmergencyAsk {
    #[serde(default)]
    reason: Option<String>,
}

#[derive(Debug, Default)]
struct Tab {
    host: Option<String>,
    seen_ms: u64,
    can_block: bool,
}

/// A última aba de cada navegador. Vive só na memória.
#[derive(Debug, Default)]
pub struct Tabs(HashMap<Browser, Tab>);

impl Tabs {
    pub fn report(&mut self, report: TabReport, now: u64) {
        let tab = self.0.entry(report.browser).or_default();
        tab.seen_ms = now;
        tab.can_block = report.can_block;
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

    /// A extensão cuida sozinha de cobrir a aba atual.
    pub fn covers_tab(&self, browser: Browser, now: u64) -> bool {
        self.alive(browser, now).is_some_and(|tab| tab.can_block && tab.host.is_some())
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
    let reply = match (method, url) {
        (Method::Post, "/tab") => {
            serde_json::from_slice(body).map(|report| json!(guardian.report_tab(report, now_ms())))
        }
        (Method::Post, "/choose") => serde_json::from_slice(body)
            .map(|choice| json!({ "home": guardian.choose_site(choice, now_ms()) })),
        (Method::Post, "/look") => serde_json::from_slice(body).map(|ask: SiteAsk| {
            json!({
                "block": guardian.look_at_site(
                    ask.browser,
                    &ask.host,
                    ask.youtube_channel_id.as_deref(),
                    ask.youtube_handle.as_deref(),
                    ask.youtube_surface.as_deref(),
                    now_ms(),
                )
            })
        }),
        (Method::Post, PASS) => serde_json::from_slice(body)
            .map(|ask: PassAsk| json!({ "error": guardian.start_pass(&ask, now_ms()).err() })),
        (Method::Post, "/emergency") => {
            // sem motivo, ou com um que não se entende, ela vale do mesmo jeito
            let ask: EmergencyAsk = serde_json::from_slice(body).unwrap_or_default();
            Ok(json!({ "ended": guardian.emergency(ask.reason, now_ms()) }))
        }
        _ => return (404, String::new()),
    };
    match reply {
        Ok(reply) => (200, reply.to_string()),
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
pub fn serve(guardian: Arc<Guardian>, port: u16) -> Result<(), String> {
    let server = Server::http((Ipv4Addr::LOCALHOST, port)).map_err(|e| e.to_string())?;
    for request in server.incoming_requests() {
        if request.url() == PASS {
            // à parte: enquanto o servidor não responde, as abas continuam sendo atendidas
            let guardian = guardian.clone();
            std::thread::spawn(move || handle(&guardian, request));
        } else {
            handle(&guardian, request);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;

    #[test]
    fn o_aviso_do_youtube_usa_o_contrato_camel_case() {
        let encoded =
            serde_json::to_string(&Reply { youtube_warning: true, ..Default::default() }).unwrap();
        assert!(encoded.contains("\"youtubeWarning\":true"));
        assert!(!encoded.contains("youtube_warning"));
    }

    fn report(host: &str, focused: bool) -> TabReport {
        TabReport {
            browser: Browser::Chrome,
            host: Some(host.into()),
            focused,
            can_block: true,
            youtube_channel_id: None,
            youtube_handle: None,
            youtube_surface: None,
        }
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
        let choice = br#"{"place":"x.com","category":null,"phase":"break","endsAt":9,"choice":"back"}"#;
        let home = r#"{"home":"http://localhost:8080"}"#;
        assert_eq!(ask(ours, Method::Post, "/choose", choice), (200, home.into()));
        assert_eq!(ask(Some("https://x.com"), Method::Post, "/choose", choice).0, 403);
        assert_eq!(ask(ours, Method::Post, "/emergency", b""), (200, r#"{"ended":false}"#.into()));
        assert_eq!(ask(None, Method::Post, "/emergency", b"").0, 403);
        let look = br#"{"browser":"chrome","host":"x.com"}"#;
        assert_eq!(ask(ours, Method::Post, "/look", look), (200, r#"{"block":null}"#.into()));
        // um id estranho nem chega a sair daqui
        let (status, refused) = ask(ours, Method::Post, PASS, br#"{"passId":"../x"}"#);
        assert!(status == 200 && refused.contains("não existe mais"), "{refused}");
        assert_eq!(ask(None, Method::Post, PASS, br#"{"passId":"p1"}"#).0, 403);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
