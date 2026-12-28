//! Escalada no dia (Fase 13, item 15; ADR-019): reincidências numa categoria endurecem a próxima intervenção
//! (`aviso -> bloqueio suave -> bloqueio duro`) e o nível volta ao padrão no dia seguinte.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::{model::EscalationSync, visits::iso_utc};

pub const ESCALATION_WARN: &str = "escalation-warn";
pub const ESCALATION_SOFT: &str = "escalation-soft";
pub const ESCALATION_HARD: &str = "escalation-hard";

/// Depois de "deixar passar" no aviso ou no bloqueio suave da escalada, libera só por este tempo.
pub const ESCALATION_PASS_MS: u64 = 15 * 60_000;

const DAY_MS: u64 = 24 * 60 * 60_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EscalationLevel {
    /// 1ª vez no dia: aviso gentil (janela normal, com "Voltar", "5 min" e "Deixar passar").
    Warn,
    /// 2ª vez no dia: bloqueio suave (tela cheia / extensão cobre o site, ainda com "Deixar passar").
    Soft,
    /// 3ª+ vez no dia: bloqueio duro (sem bypass imediato; só "Voltar" e Emergência).
    Hard,
}

pub fn level_for(hits: u32, released_today: bool) -> EscalationLevel {
    if released_today || hits == 0 {
        EscalationLevel::Warn
    } else if hits == 1 {
        EscalationLevel::Soft
    } else {
        EscalationLevel::Hard
    }
}

/// Dia local (`AAAA-MM-DD`), usando o mesmo `tzOffsetMinutes` do backend (Brasil = +180).
pub fn local_day(now_ms: u64, tz_offset_minutes: i32) -> String {
    let shifted = (i128::from(now_ms) - i128::from(tz_offset_minutes) * 60_000).max(0) as u64;
    iso_utc(shifted)[..10].to_string()
}

/// Instante UTC em ms da próxima meia-noite local (quando a escalada volta ao padrão).
pub fn local_day_end_ms(now_ms: u64, tz_offset_minutes: i32) -> u64 {
    let offset_ms = i128::from(tz_offset_minutes) * 60_000;
    let shifted = (i128::from(now_ms) - offset_ms).max(0) as u64;
    let next_midnight_shifted = (shifted / DAY_MS + 1) * DAY_MS;
    (i128::from(next_midnight_shifted) + offset_ms).max(i128::from(now_ms)) as u64
}

/// Memória local da escalada no dia (`escalation.json`): funciona sem rede e zera sozinha no dia seguinte.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DailyEscalation {
    pub day: String,
    pub hits: HashMap<String, u32>,
    pub released_today: bool,
}

impl DailyEscalation {
    /// Na virada do dia local, volta tudo ao nível padrão. Devolve `true` se mudou e precisa salvar.
    pub fn reset_if_new_day(&mut self, today: &str) -> bool {
        if self.day == today {
            return false;
        }
        self.day = today.to_string();
        self.hits.clear();
        self.released_today = false;
        true
    }

    /// Junta o que veio do backend para o mesmo dia, preservando avanços locais ainda na fila.
    pub fn merge_sync(&mut self, sync: &EscalationSync, today: &str) -> bool {
        let mut changed = self.reset_if_new_day(today);
        if sync.day != today {
            return changed;
        }
        if sync.released_today && !self.released_today {
            self.released_today = true;
            changed = true;
        }
        for (category, &remote) in &sync.hits {
            let entry = self.hits.entry(category.clone()).or_insert(0);
            if remote > *entry {
                *entry = remote;
                changed = true;
            }
        }
        changed
    }

    pub fn record_reincidence(&mut self, category: &str, today: &str) {
        self.reset_if_new_day(today);
        let entry = self.hits.entry(category.to_string()).or_insert(0);
        *entry = entry.saturating_add(1);
    }

    pub fn release(&mut self, today: &str) {
        self.reset_if_new_day(today);
        self.released_today = true;
    }

    fn effective_released(&self, sync: &EscalationSync, today: &str) -> bool {
        (self.day == today && self.released_today) || (sync.day == today && sync.released_today)
    }

    fn effective_hits(&self, sync: &EscalationSync, category: &str, today: &str) -> u32 {
        let local = if self.day == today { self.hits.get(category).copied().unwrap_or(0) } else { 0 };
        let remote = if sync.day == today { sync.hits.get(category).copied().unwrap_or(0) } else { 0 };
        local.max(remote)
    }

    /// Qual nível vale agora para esta categoria, ou `None` se a escalada está desligada ou liberada por emergência hoje.
    pub fn level(&self, sync: &EscalationSync, category: &str, today: &str) -> Option<EscalationLevel> {
        if !sync.enabled || self.effective_released(sync, today) {
            return None;
        }
        Some(level_for(self.effective_hits(sync, category, today), false))
    }

    /// Alguma categoria está em bloqueio duro pela escalada hoje? Usado na bandeja e na emergência.
    pub fn has_hard_block(&self, sync: &EscalationSync, today: &str) -> bool {
        if !sync.enabled || self.effective_released(sync, today) {
            return false;
        }
        let local_hard = self.day == today && self.hits.values().any(|&h| h >= 2);
        let remote_hard = sync.day == today && sync.hits.values().any(|&h| h >= 2);
        local_hard || remote_hard
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn enabled_sync(day: &str) -> EscalationSync {
        EscalationSync { enabled: true, day: day.into(), ..Default::default() }
    }

    #[test]
    fn sobe_aviso_suave_duro_por_categoria_e_zera_no_dia_seguinte() {
        let sync = enabled_sync("2026-12-28");
        let mut esc = DailyEscalation::default();

        assert_eq!(esc.level(&sync, "social", "2026-12-28"), Some(EscalationLevel::Warn));
        assert!(!esc.has_hard_block(&sync, "2026-12-28"));

        esc.record_reincidence("social", "2026-12-28");
        assert_eq!(esc.level(&sync, "social", "2026-12-28"), Some(EscalationLevel::Soft));
        assert_eq!(esc.level(&sync, "news", "2026-12-28"), Some(EscalationLevel::Warn));

        esc.record_reincidence("social", "2026-12-28");
        assert_eq!(esc.level(&sync, "social", "2026-12-28"), Some(EscalationLevel::Hard));
        assert!(esc.has_hard_block(&sync, "2026-12-28"));

        // virou o dia: volta ao nível padrão
        assert_eq!(esc.level(&sync, "social", "2026-12-29"), Some(EscalationLevel::Warn));
        assert!(!esc.has_hard_block(&sync, "2026-12-29"));
        assert!(esc.reset_if_new_day("2026-12-29"));
        assert!(esc.hits.is_empty());
    }

    #[test]
    fn emergencia_libera_hoje_e_volta_amanha() {
        let sync = enabled_sync("2026-12-28");
        let mut esc = DailyEscalation::default();
        esc.record_reincidence("games", "2026-12-28");
        esc.record_reincidence("games", "2026-12-28");
        assert_eq!(esc.level(&sync, "games", "2026-12-28"), Some(EscalationLevel::Hard));

        esc.release("2026-12-28");
        assert_eq!(esc.level(&sync, "games", "2026-12-28"), None);
        assert!(!esc.has_hard_block(&sync, "2026-12-28"));

        assert_eq!(
            esc.level(&enabled_sync("2026-12-29"), "games", "2026-12-29"),
            Some(EscalationLevel::Warn)
        );
    }

    #[test]
    fn calcula_dia_local_e_fim_do_dia_no_fuso() {
        // 2026-12-28T02:30:00Z em UTC-3 (offset 180) ainda é 2026-12-27 23:30
        let ms = 1_798_425_000_000;
        assert_eq!(local_day(ms, 180), "2026-12-27");
        // meia-noite local (2026-12-28 00:00-03 = 2026-12-28T03:00:00Z)
        assert_eq!(iso_utc(local_day_end_ms(ms, 180)), "2026-12-28T03:00:00.000Z");
        // 30 minutos depois já é 2026-12-28
        assert_eq!(local_day(ms + 30 * 60_000, 180), "2026-12-28");
    }

    #[test]
    fn desligada_nao_atua() {
        let sync = EscalationSync::default();
        let mut esc = DailyEscalation::default();
        esc.record_reincidence("social", "2026-12-28");
        esc.record_reincidence("social", "2026-12-28");
        assert_eq!(esc.level(&sync, "social", "2026-12-28"), None);
    }
}
