//! Arquivos locais em `%APPDATA%\br.secondbrain.guardian`: ajustes, última sincronização, fila e log.

use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};

use serde::{de::DeserializeOwned, Deserialize, Serialize};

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
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            backend_url: "http://localhost:3000".into(),
            user_id: "default-user".into(),
            app_url: "http://localhost:8080".into(),
            paused: false,
            paused_until_ms: None,
        }
    }
}

impl Settings {
    /// Valida o que veio da tela: o `userId` entra na URL, então não aceita qualquer coisa.
    pub fn with_connection(&self, url: &str, user: &str, app: &str) -> Result<Self, String> {
        let (url, app) = (clean_url(url)?, clean_url(app)?);
        let user = user.trim();
        let valid = |c: char| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '@');
        if user.is_empty() || !user.chars().all(valid) {
            return Err("O usuário só pode ter letras, números, ponto, hífen, _ e @.".into());
        }
        Ok(Self { backend_url: url, app_url: app, user_id: user.into(), ..self.clone() })
    }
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

    /// Grava ao lado e troca, para uma queda no meio não deixar o arquivo pela metade.
    pub fn save<T: Serialize>(&self, name: &str, value: &T) {
        let temp = self.dir.join(format!("{name}.tmp"));
        let result = serde_json::to_vec_pretty(value)
            .map_err(std::io::Error::other)
            .and_then(|bytes| fs::write(&temp, bytes))
            .and_then(|()| fs::rename(&temp, self.dir.join(name)));
        if let Err(error) = result {
            eprintln!("não gravou {name}: {error}");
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
        let ok = base.with_connection(" http://localhost:3001/ ", "ana", "http://app").unwrap();
        assert_eq!((ok.backend_url.as_str(), ok.paused), ("http://localhost:3001", true));
        assert!(base.with_connection("localhost", "ana", "http://app").is_err());
        assert!(base.with_connection("http://", "ana", "http://app").is_err());
        assert!(base.with_connection("http://a", "../x", "http://app").is_err());
        assert!(base.with_connection("http://a", "ana", "javascript:alert(1)").is_err());
    }
}
