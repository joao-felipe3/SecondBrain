//! Arquivos locais em `%APPDATA%\br.secondbrain.guardian`: ajustes, última sincronização, fila e log.

use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};

use serde::{de::DeserializeOwned, Deserialize, Serialize};

use crate::secret;

const MAX_LOG_BYTES: u64 = 512 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub backend_url: String,
    pub user_id: String,
    /// Onde a tela do SecondBrain abre: é para lá que "voltar para a tarefa" leva.
    pub app_url: String,
    pub paused: bool,
    /// Com hora para voltar; sem ela, a pausa vale até a pessoa retomar.
    pub paused_until_ms: Option<u64>,
    /// O herói no canto da tela. Desligado por padrão.
    pub companion: bool,
    pub companion_focus_only: bool,
    /// Raiva e decepção. Desligados por padrão: o Guardião é amigável.
    pub companion_moods: bool,
    /// Onde a pessoa o deixou, em pixels da tela.
    pub companion_at: Option<(i32, i32)>,
    /// A credencial deste aparelho. Nunca vai no JSON: fica num arquivo próprio, cifrada.
    #[serde(skip)]
    pub token: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            backend_url: "http://localhost:3000".into(),
            user_id: "default-user".into(),
            app_url: "http://localhost:8080".into(),
            paused: false,
            paused_until_ms: None,
            companion: false,
            companion_focus_only: false,
            companion_moods: false,
            companion_at: None,
            token: None,
        }
    }
}

impl Settings {
    /// Valida o que veio da tela: o `userId` entra na URL, então não aceita qualquer coisa.
    /// Sem credencial nova, a guardada continua, mas só para o mesmo servidor.
    pub fn with_connection(&self, url: &str, user: &str, app: &str, token: &str) -> Result<Self, String> {
        let (url, app) = (clean_url(url)?, clean_url(app)?);
        if !is_safe(&url) {
            return Err(INSECURE.into());
        }
        let user = user.trim();
        let valid = |c: char| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '@');
        if user.is_empty() || !user.chars().all(valid) {
            return Err("O usuário só pode ter letras, números, ponto, hífen, _ e @.".into());
        }
        let token = match token.trim() {
            "" => self.token.clone().filter(|_| url == self.backend_url),
            // vai num cabeçalho: nada de espaço ou quebra de linha no meio
            new if new.len() >= 20 && new.chars().all(|c| c.is_ascii_alphanumeric() || "-_".contains(c)) => {
                Some(new.into())
            }
            _ => return Err("A credencial está incompleta. Copie de novo no SecondBrain.".into()),
        };
        Ok(Self { backend_url: url, app_url: app, user_id: user.into(), token, ..self.clone() })
    }
}

pub const INSECURE: &str =
    "O endereço do servidor precisa começar com https://. Sem isso, só neste computador.";

/// Sem HTTPS, a credencial e os registros passariam abertos pela rede: só vale para o próprio computador.
pub fn is_safe(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("http://") else { return url.starts_with("https://") };
    let host = rest.split(['/', '?', '#', '\\']).next().unwrap_or_default();
    let host = match host.rsplit_once(':') {
        Some((name, port)) if port.chars().all(|c| c.is_ascii_digit()) => name,
        _ => host,
    };
    matches!(host.to_ascii_lowercase().as_str(), "localhost" | "127.0.0.1" | "[::1]")
}

fn clean_url(url: &str) -> Result<String, String> {
    let url = url.trim().trim_end_matches('/');
    let host = url.strip_prefix("http://").or_else(|| url.strip_prefix("https://"));
    if !host.is_some_and(|h| !h.is_empty() && !h.contains(char::is_whitespace)) {
        return Err("Os endereços precisam começar com http:// ou https://.".into());
    }
    Ok(url.into())
}

#[derive(Debug, Clone)]
pub struct Store {
    dir: PathBuf,
}

impl Store {
    pub fn new(dir: impl AsRef<Path>) -> std::io::Result<Self> {
        fs::create_dir_all(&dir)?;
        Ok(Self { dir: dir.as_ref().to_path_buf() })
    }

    /// Arquivo ausente ou estragado volta ao padrão: o Guardião não pode deixar de abrir por isso.
    pub fn load<T: DeserializeOwned + Default>(&self, name: &str) -> T {
        fs::read(self.dir.join(name))
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    pub fn save<T: Serialize>(&self, name: &str, value: &T) {
        let bytes = serde_json::to_vec_pretty(value).map_err(std::io::Error::other);
        if let Err(error) = bytes.and_then(|bytes| self.write(name, &bytes)) {
            eprintln!("não gravou {name}: {error}");
        }
    }

    /// Grava ao lado e troca, para uma queda no meio não deixar o arquivo pela metade.
    fn write(&self, name: &str, bytes: &[u8]) -> std::io::Result<()> {
        let temp = self.dir.join(format!("{name}.tmp"));
        fs::write(&temp, bytes)?;
        fs::rename(&temp, self.dir.join(name))
    }

    pub fn load_secret(&self, name: &str) -> Option<String> {
        let sealed = fs::read(self.dir.join(name)).ok()?;
        String::from_utf8(secret::unprotect(&sealed)?).ok()
    }

    /// `None` apaga. Devolve se deu certo.
    pub fn save_secret(&self, name: &str, value: Option<&str>) -> bool {
        match value {
            Some(value) => {
                secret::protect(value.as_bytes()).is_some_and(|sealed| self.write(name, &sealed).is_ok())
            }
            None => {
                let path = self.dir.join(name);
                fs::remove_file(&path).is_ok() || !path.exists()
            }
        }
    }

    /// O log nunca recebe título de janela.
    pub fn log(&self, line: &str) {
        let path = self.dir.join("guardian.log");
        if fs::metadata(&path).is_ok_and(|m| m.len() > MAX_LOG_BYTES) {
            let _ = fs::rename(&path, self.dir.join("guardian.old.log"));
        }
        if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(file, "{line}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grava_le_e_sobrevive_a_arquivo_estragado() {
        let dir = std::env::temp_dir().join(format!("guardian-store-{}", std::process::id()));
        let store = Store::new(&dir).unwrap();
        let settings = Settings { paused: true, ..Default::default() };
        store.save("s.json", &settings);
        store.save("s.json", &settings);
        assert_eq!(store.load::<Settings>("s.json"), settings);
        fs::write(dir.join("s.json"), "{quebrado").unwrap();
        assert_eq!(store.load::<Settings>("s.json"), Settings::default());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn valida_endereco_e_usuario() {
        let base = Settings { paused: true, ..Default::default() };
        let ok = base.with_connection(" http://localhost:3001/ ", "ana", "http://app", "").unwrap();
        assert_eq!((ok.backend_url.as_str(), ok.paused), ("http://localhost:3001", true));
        assert!(base.with_connection("localhost", "ana", "http://app", "").is_err());
        assert!(base.with_connection("http://", "ana", "http://app", "").is_err());
        assert!(base.with_connection("https://a", "../x", "http://app", "").is_err());
        assert!(base.with_connection("https://a", "ana", "javascript:alert(1)", "").is_err());
    }

    #[test]
    fn sem_https_so_o_proprio_computador() {
        for ok in
            ["https://api.exemplo.com", "http://localhost:3000", "http://127.0.0.1:9/x", "http://[::1]:3000"]
        {
            assert!(is_safe(ok), "{ok}");
        }
        for bad in [
            "http://api.exemplo.com",
            "http://192.168.0.5:3000",
            "http://localhost.exemplo.com",
            "http://localhost@exemplo.com",
            "http://localhost:3000@exemplo.com",
            "ftp://localhost",
        ] {
            assert!(!is_safe(bad), "{bad}");
        }
    }

    #[test]
    fn a_credencial_fica_no_mesmo_servidor_e_fora_dos_ajustes() {
        let token = "sbg_abcdefghijklmnopqrstuvwxyz";
        let base = Settings::default().with_connection("https://a", "ana", "https://app", token).unwrap();
        assert_eq!(base.token.as_deref(), Some(token));
        assert!(!serde_json::to_string(&base).unwrap().contains("sbg_"));
        let keep = |url| base.with_connection(url, "ana", "https://app", " ").unwrap().token;
        assert_eq!(keep("https://a/").as_deref(), Some(token));
        assert_eq!(keep("https://outro"), None);
        for bad in ["sbg_curta", "sbg_abcdefghijklmnop\r\nX: 1"] {
            assert!(base.with_connection("https://a", "ana", "https://app", bad).is_err());
        }
    }

    #[cfg(windows)]
    #[test]
    fn guarda_a_credencial_cifrada_e_apaga() {
        let dir = std::env::temp_dir().join(format!("guardian-secret-{}", std::process::id()));
        let store = Store::new(&dir).unwrap();
        assert_eq!(store.load_secret("c.bin"), None);
        assert!(store.save_secret("c.bin", Some("sbg_segredo")));
        assert_eq!(store.load_secret("c.bin").as_deref(), Some("sbg_segredo"));
        assert!(!fs::read(dir.join("c.bin")).unwrap().windows(7).any(|part| part == b"segredo"));
        assert!(store.save_secret("c.bin", None) && store.save_secret("c.bin", None));
        assert_eq!(store.load_secret("c.bin"), None);
        fs::remove_dir_all(dir).unwrap();
    }
}
