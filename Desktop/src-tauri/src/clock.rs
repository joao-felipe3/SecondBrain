//! Hora do computador.

use std::time::{SystemTime, UNIX_EPOCH};

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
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
