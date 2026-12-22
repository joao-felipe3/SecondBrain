//! Conversa com o backend do SecondBrain.

use std::time::Duration;

use ureq::{
    tls::{TlsConfig, TlsProvider},
    Agent,
};

use crate::{
    clock::tz_offset_minutes,
    model::{Notice, Outgoing, SyncData},
    store::Settings,
};

#[derive(Debug, PartialEq)]
pub enum Delivery {
    /// Entregue, com os avisos de cota que ele causou.
    Done(Vec<Notice>),
    /// O backend recusou: mandar de novo daria no mesmo.
    Refused(u16),
    /// Sem rede ou erro do servidor: fica na fila.
    Retry(String),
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
        let config =
            Agent::config_builder().timeout_global(Some(Duration::from_secs(10))).tls_config(tls).build();
        Self { agent: config.into() }
    }
}

fn describe(error: &ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(code) => format!("o servidor respondeu {code}"),
        _ => "sem conexão com o SecondBrain".into(),
    }
}

impl Backend {
    pub fn sync(&self, settings: &Settings) -> Result<SyncData, String> {
        let mut url = format!("{}/monitoring/{}/guardian/sync", settings.backend_url, settings.user_id);
        if let Some(offset) = tz_offset_minutes() {
            url += &format!("?tzOffsetMinutes={offset}");
        }
        let mut response = self.agent.get(url).call().map_err(|e| describe(&e))?;
        response.body_mut().read_json().map_err(|_| "resposta inesperada do servidor".into())
    }

    pub fn send(&self, settings: &Settings, item: &Outgoing) -> Delivery {
        let url = format!("{}/monitoring/{}/{}", settings.backend_url, settings.user_id, item.path());
        match self.agent.post(url).send_json(item) {
            Ok(mut response) => {
                // já foi aceito: uma resposta estranha não faz mandar de novo
                let answer: Answer = response.body_mut().read_json().unwrap_or_default();
                Delivery::Done(answer.notices)
            }
            Err(ureq::Error::StatusCode(code))
                if (400..500).contains(&code) && code != 408 && code != 429 =>
            {
                Delivery::Refused(code)
            }
            Err(error) => Delivery::Retry(describe(&error)),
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
            ("503 Service Unavailable", Delivery::Retry("o servidor respondeu 503".into())),
        ] {
            let (settings, server) = serve(status, "{}");
            assert_eq!(Backend::default().send(&settings, &signal()), expected);
            let request = server.join().unwrap();
            assert!(request.replace(' ', "").contains(r#""dopamineCategory":"games""#), "{request}");
        }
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
