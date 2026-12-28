//! Lê a janela ativa só com consultas comuns do Windows. Não injeta código, não instala gancho e não abre
//! outro processo com permissão de alterar nada: é o que evita conflito com anticheat (ADR-019). O máximo que pede a
//! outra janela é vir para a frente, se minimizar ou fechar normalmente (`WM_CLOSE`), como faria a barra de tarefas.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowAction {
    Focus,
    Minimize,
    /// Pedido normal de fechamento (`WM_CLOSE`): nunca mata processo à força nem injeta código (ADR-019).
    Close,
}

pub struct Foreground {
    pub window: isize,
    pub exe: String,
    pub title: String,
    /// Sem teclado nem mouse há este tempo.
    pub idle_ms: u64,
}

#[cfg(windows)]
pub fn read() -> Option<Foreground> {
    use windows_sys::Win32::{
        Foundation::CloseHandle,
        System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION},
        UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId},
    };

    // SAFETY: cada chamada recebe um buffer nosso com o tamanho certo, e o handle aberto é fechado aqui.
    unsafe {
        let window = GetForegroundWindow();
        if window.is_null() {
            return None;
        }
        let mut pid = 0;
        GetWindowThreadProcessId(window, &mut pid);
        // a própria janela do Guardião pode travar o GetWindowText e não interessa
        if pid == 0 || pid == std::process::id() {
            return None;
        }

        let mut path = [0u16; 1024];
        let mut size = path.len() as u32;
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        let named = !process.is_null() && {
            let ok = QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut size) != 0;
            CloseHandle(process);
            ok
        };
        // processo protegido sem nome ainda pode ser reconhecido pelo título
        let path = if named { String::from_utf16_lossy(&path[..size as usize]) } else { String::new() };

        let mut title = [0u16; 512];
        let length = GetWindowTextW(window, title.as_mut_ptr(), title.len() as i32).max(0) as usize;

        Some(Foreground {
            window: window as isize,
            exe: path.rsplit('\\').next().unwrap_or_default().to_string(),
            title: String::from_utf16_lossy(&title[..length]),
            idle_ms: crate::clock::idle_ms(),
        })
    }
}

/// Devolve o foco à janela de antes, a minimiza ou envia o pedido normal de fechamento (`WM_CLOSE`).
#[cfg(windows)]
pub fn hand_back(window: isize, action: WindowAction) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        PostMessageW, SetForegroundWindow, ShowWindowAsync, SW_MINIMIZE, WM_CLOSE,
    };

    // SAFETY: cada função aceita um identificador que já não existe; nesse caso, não faz nada.
    unsafe {
        match action {
            WindowAction::Focus => {
                SetForegroundWindow(window as _);
            }
            WindowAction::Minimize => {
                ShowWindowAsync(window as _, SW_MINIMIZE);
            }
            WindowAction::Close => {
                PostMessageW(window as _, WM_CLOSE, 0, 0);
            }
        }
    }
}

#[cfg(not(windows))]
pub fn hand_back(_window: isize, _action: WindowAction) {}

#[cfg(not(windows))]
pub fn read() -> Option<Foreground> {
    None
}

#[cfg(test)]
mod tests {
    /// Garante a regra da ADR-019: nenhum caminho no código de janelas mata processo à força nem injeta código.
    #[test]
    fn nunca_usa_kill_forcado_nem_injecao() {
        let code = include_str!("foreground.rs").split("#[cfg(test)]").next().unwrap_or_default();
        for forbidden in [
            "TerminateProcess",
            "PROCESS_TERMINATE",
            "WriteProcessMemory",
            "CreateRemoteThread",
            "SetWindowsHookEx",
        ] {
            assert!(!code.contains(forbidden), "API proibida pela ADR-019: {forbidden}");
        }
    }
}
