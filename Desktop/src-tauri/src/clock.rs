//! Hora do computador.

use std::time::{SystemTime, UNIX_EPOCH};

use crate::contract::Pulse;

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

/// Há quanto tempo ninguém mexe no teclado nem no mouse. O Windows só conta a hora, e não o que foi digitado.
#[cfg(windows)]
pub fn idle_ms() -> u64 {
    use windows_sys::Win32::{
        System::SystemInformation::GetTickCount,
        UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
    };

    let mut last = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    // SAFETY: a função só preenche a estrutura, que diz o próprio tamanho.
    unsafe {
        if GetLastInputInfo(&mut last) == 0 {
            return 0;
        }
        // os dois dão a volta juntos a cada 49 dias
        u64::from(GetTickCount().wrapping_sub(last.dwTime))
    }
}

#[cfg(not(windows))]
pub fn idle_ms() -> u64 {
    0
}

/// Os relógios para vigiar um contrato. Os do sistema não mudam quando a pessoa acerta a hora.
#[cfg(windows)]
pub fn pulse() -> Pulse {
    use windows_sys::Win32::System::{
        SystemInformation::GetTickCount64, WindowsProgramming::QueryUnbiasedInterruptTime,
    };

    let mut awake = 0;
    // SAFETY: uma não recebe nada, e a outra só preenche o número que recebe.
    let uptime = unsafe {
        QueryUnbiasedInterruptTime(&mut awake);
        GetTickCount64()
    };
    Pulse { now: now_ms(), uptime, awake: awake / 10_000, session: session() }
}

#[cfg(not(windows))]
pub fn pulse() -> Pulse {
    let now = now_ms();
    Pulse { now, uptime: now, awake: now, session: 0 }
}

/// Um número que o Windows dá a cada entrada da pessoa; 0 se não der para saber.
#[cfg(windows)]
fn session() -> u64 {
    use windows_sys::Win32::{
        Foundation::CloseHandle,
        Security::{GetTokenInformation, TokenStatistics, TOKEN_QUERY, TOKEN_STATISTICS},
        System::Threading::{GetCurrentProcess, OpenProcessToken},
    };

    let mut token = std::ptr::null_mut();
    let mut stats = TOKEN_STATISTICS::default();
    let mut size = size_of::<TOKEN_STATISTICS>() as u32;
    // SAFETY: o identificador é do nosso próprio processo e fechado aqui; o buffer tem o tamanho informado.
    let ok = unsafe {
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return 0;
        }
        let buffer = (&raw mut stats).cast();
        let ok = GetTokenInformation(token, TokenStatistics, buffer, size, &mut size);
        CloseHandle(token);
        ok
    };
    let id = stats.AuthenticationId;
    if ok == 0 {
        0
    } else {
        (id.HighPart as u32 as u64) << 32 | u64::from(id.LowPart)
    }
}

/// Minutos que faltam para o UTC, como o `getTimezoneOffset` do navegador: em Brasília, 180.
#[cfg(windows)]
pub fn tz_offset_minutes() -> Option<i32> {
    use windows_sys::Win32::System::Time::{
        GetTimeZoneInformation, TIME_ZONE_ID_INVALID, TIME_ZONE_INFORMATION,
    };
    const DAYLIGHT: u32 = 2;

    let mut zone = TIME_ZONE_INFORMATION::default();
    // SAFETY: a função só preenche a estrutura que recebe.
    let id = unsafe { GetTimeZoneInformation(&mut zone) };
    if id == TIME_ZONE_ID_INVALID {
        return None;
    }
    Some(zone.Bias + if id == DAYLIGHT { zone.DaylightBias } else { zone.StandardBias })
}

#[cfg(not(windows))]
pub fn tz_offset_minutes() -> Option<i32> {
    None
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn o_tempo_parado_e_plausivel() {
        assert!(idle_ms() <= pulse().uptime);
    }

    #[test]
    fn os_relogios_andam_juntos_na_mesma_sessao() {
        let first = pulse();
        std::thread::sleep(std::time::Duration::from_millis(60));
        let second = pulse();
        assert!(first.session != 0 && first.session == second.session);
        for step in [second.now - first.now, second.uptime - first.uptime, second.awake - first.awake] {
            assert!((30..5_000).contains(&step), "{step}");
        }
        assert!(second.awake <= second.uptime + 1_000);
    }
}
