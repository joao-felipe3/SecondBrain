//! "Iniciar com o Windows": desligado por padrão, só para este usuário e só quando a pessoa marca. Usa a mesma chave que
//! aparece em Inicializar, no Gerenciador de Tarefas, então também dá para desligar por lá.

const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// Onde o Gerenciador de Tarefas guarda o que a pessoa desligou.
const APPROVED: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";

pub struct Autostart {
    run: String,
    approved: String,
    name: String,
}

impl Autostart {
    /// Com a pasta de teste, o nome é outro: não mexe na escolha de uso.
    pub fn new(testing: bool) -> Self {
        let name = if testing { "SecondBrain Guardian (teste)" } else { "SecondBrain Guardian" };
        Self { run: RUN.into(), approved: APPROVED.into(), name: name.into() }
    }

    /// Vale para este programa? Um registro que aponta para outra cópia conta como desligado.
    pub fn is_on(&self) -> bool {
        let ours = registry::read(&self.run, &self.name).zip(command());
        // o primeiro byte ímpar é "desligado"
        let blocked =
            registry::read(&self.approved, &self.name).is_some_and(|v| v.first().is_some_and(|b| b % 2 == 1));
        ours.is_some_and(|(saved, command)| saved == command) && !blocked
    }

    pub fn set(&self, on: bool) -> Result<(), String> {
        let done = if on {
            let command = command().ok_or("não achei o caminho deste programa")?;
            registry::delete(&self.approved, &self.name) && registry::write(&self.run, &self.name, &command)
        } else {
            registry::delete(&self.run, &self.name)
        };
        done.then_some(()).ok_or_else(|| "O Windows não deixou mudar a inicialização.".into())
    }
}

/// O caminho entre aspas, como o Windows espera, em UTF-16 com o zero do fim.
fn command() -> Option<Vec<u8>> {
    let exe = std::env::current_exe().ok()?;
    let text = format!("\"{}\"\0", exe.to_str()?);
    Some(text.encode_utf16().flat_map(u16::to_le_bytes).collect())
}

#[cfg(windows)]
mod registry {
    use windows_sys::Win32::{
        Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS},
        System::Registry::{
            RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_BINARY,
            RRF_RT_REG_SZ,
        },
    };

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain([0]).collect()
    }

    pub fn read(key: &str, name: &str) -> Option<Vec<u8>> {
        let mut data = vec![0u8; 2_048];
        let mut size = data.len() as u32;
        // SAFETY: os textos terminam em zero e vivem até o fim da chamada; `size` diz o tamanho do buffer.
        let result = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                wide(key).as_ptr(),
                wide(name).as_ptr(),
                RRF_RT_REG_SZ | RRF_RT_REG_BINARY,
                std::ptr::null_mut(),
                data.as_mut_ptr().cast(),
                &mut size,
            )
        };
        data.truncate(size as usize);
        (result == ERROR_SUCCESS).then_some(data)
    }

    pub fn write(key: &str, name: &str, data: &[u8]) -> bool {
        // SAFETY: como em `read`; o Windows só lê os `data.len()` bytes.
        unsafe {
            RegSetKeyValueW(
                HKEY_CURRENT_USER,
                wide(key).as_ptr(),
                wide(name).as_ptr(),
                REG_SZ,
                data.as_ptr().cast(),
                data.len() as u32,
            ) == ERROR_SUCCESS
        }
    }

    /// O que já não existe conta como apagado.
    pub fn delete(key: &str, name: &str) -> bool {
        // SAFETY: como em `read`.
        let result =
            unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, wide(key).as_ptr(), wide(name).as_ptr()) };
        result == ERROR_SUCCESS || result == ERROR_FILE_NOT_FOUND
    }
}

#[cfg(not(windows))]
mod registry {
    pub fn read(_key: &str, _name: &str) -> Option<Vec<u8>> {
        None
    }
    pub fn write(_key: &str, _name: &str, _data: &[u8]) -> bool {
        false
    }
    pub fn delete(_key: &str, _name: &str) -> bool {
        false
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn liga_desliga_e_respeita_o_gerenciador_de_tarefas() {
        // chave só do teste: nada aqui faz algo iniciar com o Windows
        let key = format!(r"Software\SecondBrainGuardianTest-{}", std::process::id());
        let auto = Autostart { run: key.clone(), approved: format!(r"{key}\Approved"), name: "teste".into() };
        assert!(!auto.is_on());
        auto.set(true).unwrap();
        assert!(auto.is_on());

        assert!(registry::write(&auto.approved, "teste", &[3, 0, 0, 0]));
        assert!(!auto.is_on(), "desligado no Gerenciador de Tarefas");
        auto.set(true).unwrap();
        assert!(auto.is_on());

        assert!(registry::write(&auto.run, "teste", &[b'x', 0, 0, 0]));
        assert!(!auto.is_on(), "aponta para outra cópia");
        auto.set(false).unwrap();
        auto.set(false).unwrap();
        assert!(registry::read(&auto.run, "teste").is_none());

        use windows_sys::Win32::System::Registry::{RegDeleteTreeW, HKEY_CURRENT_USER};
        let wide: Vec<u16> = key.encode_utf16().chain([0]).collect();
        // SAFETY: o texto termina em zero, e a chave é a que este teste criou.
        unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, wide.as_ptr()) };
    }
}
