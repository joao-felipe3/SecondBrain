//! Conversa com o backend do SecondBrain.

use std::time::Duration;

use ureq::{
    tls::{TlsConfig, TlsProvider},
    Agent, RequestBuilder,
};

use crate::{
    clock::tz_offset_minutes,
    model::{Notice, Outgoing, SyncData},
    store::{is_safe, Settings, INSECURE},
};

#[derive(Debug, PartialEq)]
pub enum Failure {
    /// Falta a credencial, ou ela não vale mais. Só a pessoa resolve.
    NeedsLogin,
    /// Sem rede, erro do servidor ou configuração errada.
    Other(String),
}

#[derive(Debug, PartialEq)]
pub enum Delivery {
    /// Entregue, com os avisos de cota que ele causou.
    Done(Vec<Notice>),
    /// O backend recusou: mandar de novo daria no mesmo.
    Refused(u16),
    /// Não chegou a ser aceito: fica na fila.
    Retry(Failure),
}

#[derive(Default, serde::Deserialize)]
struct Answer {
    #[serde(default)]
    notices: Vec<Notice>,
}

pub struct Backend {
    agent: Agent,
}

impl Default for Backend {
    fn default() -> Self {
        let tls = TlsConfig::builder().provider(TlsProvider::NativeTls).build();
        let config = Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(10)))
            .tls_config(tls)
            // um desvio viraria uma leitura noutro endereço, e o registro sumiria como se tivesse sido aceito
            .max_redirects(0)
            .build();
        Self { agent: config.into() }
    }
}

fn failure(error: &ureq::Error) -> Failure {
    match error {
        ureq::Error::StatusCode(401) => Failure::NeedsLogin,
        ureq::Error::StatusCode(403) => {
            Failure::Other("o servidor não aceita este usuário: confira em Conexão".into())
        }
        ureq::Error::StatusCode(code) => status_failure(*code),
        _ => Failure::Other("sem conexão com o SecondBrain".into()),
    }
}

fn status_failure(code: u16) -> Failure {
    Failure::Other(format!("o servidor respondeu {code}"))
}

/// A credencial só sai por conexão segura, mesmo que o endereço tenha sido gravado por uma versão antiga.
fn check(settings: &Settings) -> Result<(), Failure> {
    is_safe(&settings.backend_url).then_some(()).ok_or_else(|| Failure::Other(INSECURE.into()))
}

fn sign<B>(request: RequestBuilder<B>, settings: &Settings) -> RequestBuilder<B> {
    match &settings.token {
        Some(token) => request.header("Authorization", format!("Bearer {token}")),
        None => request,
    }
}

impl Backend {
    pub fn sync(&self, settings: &Settings) -> Result<SyncData, Failure> {
        check(settings)?;
        let mut url = format!("{}/monitoring/{}/guardian/sync", settings.backend_url, settings.user_id);
        if let Some(offset) = tz_offset_minutes() {
            url += &format!("?tzOffsetMinutes={offset}");
        }
        let mut response = sign(self.agent.get(url), settings).call().map_err(|e| failure(&e))?;
        response.body_mut().read_json().map_err(|_| Failure::Other("resposta inesperada do servidor".into()))
    }

    pub fn send(&self, settings: &Settings, item: &Outgoing) -> Delivery {
        if let Err(error) = check(settings) {
            return Delivery::Retry(error);
        }
        let url = format!("{}/{}", settings.backend_url, item.path(&settings.user_id));
        match sign(self.agent.post(url), settings).send_json(item) {
            Ok(response) if response.status().is_redirection() => {
                Delivery::Retry(status_failure(response.status().as_u16()))
            }
            Ok(mut response) => {
                // já foi aceito: uma resposta estranha não faz mandar de novo
                let answer: Answer = response.body_mut().read_json().unwrap_or_default();
                Delivery::Done(answer.notices)
            }
            Err(ureq::Error::StatusCode(code))
                if (400..500).contains(&code) && !matches!(code, 401 | 403 | 408 | 429) =>
            {
                Delivery::Refused(code)
            }
            Err(error) => Delivery::Retry(failure(&error)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Signal;
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };

    /// Servidor de uma resposta só; devolve o endereço e o pedido recebido.
    fn serve(status: &str, body: &str) -> (Settings, std::thread::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let backend_url = format!("http://{}", listener.local_addr().unwrap());
        let reply = format!(
            "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        let handle = std::thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut request = String::new();
            let mut buffer = [0; 4096];
            loop {
                let n = socket.read(&mut buffer).unwrap();
                request.push_str(&String::from_utf8_lossy(&buffer[..n]));
                if n == 0 || request.starts_with("GET") || request.ends_with('}') {
                    break;
                }
            }
            socket.write_all(reply.as_bytes()).unwrap();
            request
        });
        (Settings { backend_url, user_id: "ana".into(), ..Default::default() }, handle)
    }

    fn signal() -> Outgoing {
        Outgoing::Signal(Signal {
            source: "os-guardian".into(),
            dopamine_category: "games".into(),
            duration_seconds: 5,
            occurred_at: "2026-12-21T10:00:00.000Z".into(),
            client_event_id: "pc-1-games".into(),
            continuation: false,
            app_or_site: None,
            tz_offset_minutes: Some(180),
        })
    }

    #[test]
    fn le_a_sincronizacao() {
        let body = r#"{"active":true,"activeWindows":[{"startsAt":10,"endsAt":20}],"shareDetails":false,"categories":[{"id":"games","enabled":true,"sources":[{"matchType":"app","pattern":"steam.exe"}],"dailyQuotaMinutes":null}],"ignored":[{"matchType":"keyword","pattern":"aula"}],"rules":[{"id":"1","name":"r","trigger":{"type":"dopamine-source"},"action":{"type":"soft-block"},"cooldownMinutes":30}]}"#;
        let (settings, server) = serve("200 OK", body);
        let data = Backend::default().sync(&settings).unwrap();
        assert!(data.may_intervene(10) && !data.may_intervene(20));
        assert!(data.active && data.rules.len() == 1 && data.ignored.len() == 1);
        assert!(server.join().unwrap().starts_with("GET /monitoring/ana/guardian/sync?tzOffsetMinutes="));
    }

    #[test]
    fn envio_separa_aceito_recusado_e_tentar_de_novo() {
        for (status, expected) in [
            ("201 Created", Delivery::Done(vec![])),
            ("400 Bad Request", Delivery::Refused(400)),
            ("503 Service Unavailable", Delivery::Retry(Failure::Other("o servidor respondeu 503".into()))),
            ("302 Found", Delivery::Retry(Failure::Other("o servidor respondeu 302".into()))),
            // credencial vencida ou cancelada: o registro não pode se perder
            ("401 Unauthorized", Delivery::Retry(Failure::NeedsLogin)),
            (
                "403 Forbidden",
                Delivery::Retry(Failure::Other(
                    "o servidor não aceita este usuário: confira em Conexão".into(),
                )),
            ),
        ] {
            let (settings, server) = serve(status, "{}");
            assert_eq!(Backend::default().send(&settings, &signal()), expected);
            let request = server.join().unwrap();
            assert!(request.replace(' ', "").contains(r#""dopamineCategory":"games""#), "{request}");
        }
    }

    #[test]
    fn manda_a_credencial_e_reconhece_quando_ela_nao_vale() {
        let (mut settings, server) = serve("401 Unauthorized", "{}");
        settings.token = Some("sbg_credencial".into());
        assert_eq!(Backend::default().sync(&settings).unwrap_err(), Failure::NeedsLogin);
        assert!(server.join().unwrap().to_lowercase().contains("authorization: bearer sbg_credencial"));

        let (mut settings, server) = serve("201 Created", "{}");
        settings.token = Some("sbg_credencial".into());
        Backend::default().send(&settings, &signal());
        assert!(server.join().unwrap().to_lowercase().contains("authorization: bearer sbg_credencial"));

        let (settings, server) = serve("201 Created", "{}");
        Backend::default().send(&settings, &signal());
        assert!(!server.join().unwrap().to_lowercase().contains("authorization"));
    }

    #[test]
    fn sem_https_nada_sai_para_outro_computador() {
        let settings = Settings { backend_url: "http://192.0.2.1".into(), ..Default::default() };
        let refused = Failure::Other(INSECURE.into());
        assert_eq!(Backend::default().sync(&settings).unwrap_err(), refused);
        assert_eq!(Backend::default().send(&settings, &signal()), Delivery::Retry(refused));
    }

    #[test]
    fn o_aviso_de_cota_volta_na_resposta_do_sinal() {
        let body = r#"{"recorded":true,"signal":{},"notices":[{"title":"t","message":"m","category":"social","usedMinutes":8,"quotaMinutes":10}]}"#;
        let (settings, server) = serve("201 Created", body);
        let Delivery::Done(notices) = Backend::default().send(&settings, &signal()) else { panic!() };
        assert_eq!((notices[0].used_minutes, notices[0].quota_minutes), (8, 10.0));
        server.join().unwrap();
    }

    #[test]
    fn sem_servidor_fica_para_depois() {
        let port = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        let settings = Settings { backend_url: format!("http://127.0.0.1:{port}"), ..Default::default() };
        assert!(matches!(Backend::default().send(&settings, &signal()), Delivery::Retry(_)));
    }
}
