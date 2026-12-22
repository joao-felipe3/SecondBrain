//! Transforma "o que está na frente agora", lido a cada segundo, em visitas com começo e duração.

use crate::model::Signal;

/// Passar por cima de uma janela não é uma visita.
const MIN_VISIT_MS: u64 = 3_000;
/// Sair e voltar neste tempo é a mesma visita, e não outra distração.
const AWAY_MS: u64 = 10_000;
/// Sem leitura por mais que isto: o computador dormiu ou o relógio mudou.
const GAP_MS: u64 = 10_000;
/// Uma visita longa sai em partes, para a cota andar enquanto ela acontece.
const PART_MS: u64 = 5 * 60_000;

#[derive(Debug, Clone, PartialEq)]
pub struct Seen {
    pub category: String,
    pub app: String,
}

#[derive(Debug)]
struct Visit {
    id: u64,
    seen: Seen,
    started_ms: u64,
    counted_ms: u64,
    last_seen_ms: u64,
    continuation: bool,
}

#[derive(Debug, Default)]
pub struct Tracker {
    visit: Option<Visit>,
    last_tick_ms: Option<u64>,
    next_id: u64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Part {
    pub seen: Seen,
    pub started_ms: u64,
    pub duration_ms: u64,
    pub continuation: bool,
}

impl Part {
    pub fn into_signal(self, share_details: bool) -> Signal {
        Signal {
            source: "os-guardian".into(),
            client_event_id: format!("pc-{}-{}", self.started_ms, self.seen.category),
            dopamine_category: self.seen.category,
            duration_seconds: self.duration_ms / 1000,
            occurred_at: iso_utc(self.started_ms),
            continuation: self.continuation,
            app_or_site: share_details.then_some(self.seen.app),
            tz_offset_minutes: None,
        }
    }
}

impl Tracker {
    pub fn observe(&mut self, now_ms: u64, seen: Option<Seen>) -> Vec<Part> {
        let mut parts = Vec::new();
        let last_tick = self.last_tick_ms.replace(now_ms);
        if last_tick.is_some_and(|last| now_ms < last || now_ms - last > GAP_MS) {
            parts.extend(self.close());
        }

        if let Some(visit) = &mut self.visit {
            // trocar de app dentro da mesma categoria continua a mesma visita
            if seen.as_ref().is_some_and(|s| s.category == visit.seen.category) {
                if last_tick == Some(visit.last_seen_ms) {
                    visit.counted_ms += now_ms - visit.last_seen_ms;
                }
                visit.last_seen_ms = now_ms;
                if visit.counted_ms >= PART_MS {
                    parts.push(visit.part());
                    visit.started_ms = now_ms;
                    visit.counted_ms = 0;
                    visit.continuation = true;
                }
                return parts;
            }
            if seen.is_none() && now_ms - visit.last_seen_ms < AWAY_MS {
                return parts;
            }
            parts.extend(self.close());
        }

        self.next_id += 1;
        let id = self.next_id;
        self.visit = seen.map(|seen| Visit {
            id,
            seen,
            started_ms: now_ms,
            counted_ms: 0,
            last_seen_ms: now_ms,
            continuation: false,
        });
        parts
    }

    /// Termina a visita aberta: pausa, saída do programa ou fim da distração.
    pub fn close(&mut self) -> Option<Part> {
        let visit = self.visit.take()?;
        let min = if visit.continuation { 1_000 } else { MIN_VISIT_MS };
        (visit.counted_ms >= min).then(|| visit.part())
    }

    /// Depois da tela da intenção: o tempo em que ela ficou aberta não conta, e a visita continua a mesma.
    pub fn resume(&mut self, now_ms: u64) {
        if let Some(visit) = &mut self.visit {
            visit.last_seen_ms = now_ms;
            self.last_tick_ms = Some(now_ms);
        }
    }

    /// Manda já o que passou desta visita, que segue como continuação.
    pub fn split(&mut self, now_ms: u64) -> Option<Part> {
        let visit = self.visit.as_mut().filter(|visit| visit.counted_ms >= 1_000)?;
        let part = visit.part();
        visit.started_ms = now_ms;
        visit.counted_ms = 0;
        visit.continuation = true;
        Some(part)
    }

    /// Quanto a visita aberta já somou e ainda não saiu em nenhuma parte.
    pub fn open_ms(&self, category: &str) -> u64 {
        self.visit.as_ref().filter(|visit| visit.seen.category == category).map_or(0, |v| v.counted_ms)
    }

    pub fn visit_id(&self) -> Option<u64> {
        self.visit.as_ref().map(|visit| visit.id)
    }

    /// O número da visita aberta, depois que ela deixou de ser só uma passagem. O app na frente pode já ser outro.
    pub fn settled(&self) -> Option<u64> {
        let visit = self.visit.as_ref()?;
        (visit.continuation || visit.counted_ms >= MIN_VISIT_MS).then_some(visit.id)
    }

    pub fn current(&self) -> Option<&Seen> {
        self.visit.as_ref().map(|visit| &visit.seen)
    }
}

impl Visit {
    fn part(&self) -> Part {
        Part {
            seen: self.seen.clone(),
            started_ms: self.started_ms,
            duration_ms: self.counted_ms,
            continuation: self.continuation,
        }
    }
}

/// Milissegundos desde 1970 em ISO 8601, sem trazer uma biblioteca de datas só para isto.
pub fn iso_utc(ms: u64) -> String {
    let secs = ms / 1000;
    let (days, rest) = ((secs / 86_400) as i64, secs % 86_400);
    // "civil from days", de Howard Hinnant: o ano começa em março
    let z = days + 719_468;
    let era = z / 146_097;
    let doe = z % 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rest / 3600,
        rest / 60 % 60,
        rest % 60,
        ms % 1000
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn games() -> Option<Seen> {
        Some(Seen { category: "games".into(), app: "steam.exe".into() })
    }

    /// Uma leitura por segundo, de `from` até `to`, inclusive.
    fn run(tracker: &mut Tracker, from: u64, to: u64, seen: Option<Seen>) -> Vec<Part> {
        (from..=to).flat_map(|s| tracker.observe(s * 1000, seen.clone())).collect()
    }

    #[test]
    fn visita_curta_demais_some() {
        let mut t = Tracker::default();
        run(&mut t, 0, 2, games());
        assert!(run(&mut t, 3, 30, None).is_empty());
    }

    #[test]
    fn visita_termina_depois_da_tolerancia_sem_contar_o_tempo_fora() {
        let mut t = Tracker::default();
        run(&mut t, 100, 160, games());
        let parts = run(&mut t, 161, 200, None);
        assert_eq!(parts.len(), 1);
        assert_eq!((parts[0].started_ms, parts[0].duration_ms), (100_000, 60_000));
        assert!(!parts[0].continuation);
    }

    #[test]
    fn sair_e_voltar_logo_e_a_mesma_visita() {
        let mut t = Tracker::default();
        run(&mut t, 0, 20, games());
        assert!(run(&mut t, 21, 25, None).is_empty());
        assert!(run(&mut t, 26, 36, games()).is_empty());
        assert_eq!(t.close().unwrap().duration_ms, 30_000);
    }

    #[test]
    fn mudar_de_categoria_fecha_na_hora() {
        let mut t = Tracker::default();
        run(&mut t, 0, 10, games());
        let social = Some(Seen { category: "social".into(), app: "x.exe".into() });
        let parts = run(&mut t, 11, 11, social);
        assert_eq!(parts[0].seen.category, "games");
        assert_eq!(t.current().unwrap().category, "social");
    }

    #[test]
    fn visita_longa_sai_em_partes_com_ids_diferentes() {
        let mut t = Tracker::default();
        let mut parts = run(&mut t, 0, 720, games());
        parts.extend(t.close());
        assert_eq!(parts.iter().map(|p| p.duration_ms / 1000).collect::<Vec<_>>(), [300, 300, 120]);
        assert_eq!(parts.iter().map(|p| p.continuation).collect::<Vec<_>>(), [false, true, true]);
        let ids: std::collections::HashSet<_> =
            parts.into_iter().map(|p| p.into_signal(false).client_event_id).collect();
        assert_eq!(ids.len(), 3);
    }

    #[test]
    fn computador_que_dormiu_nao_vira_tempo_de_jogo() {
        let mut t = Tracker::default();
        run(&mut t, 0, 30, games());
        let parts = t.observe(9_000_000, games());
        assert_eq!(parts[0].duration_ms, 30_000);
        assert_eq!(t.close(), None);
    }

    #[test]
    fn relogio_que_voltou_nao_quebra() {
        let mut t = Tracker::default();
        run(&mut t, 100, 130, games());
        assert_eq!(t.observe(50_000, games())[0].duration_ms, 30_000);
    }

    #[test]
    fn o_nome_do_app_so_vai_com_opt_in() {
        let part = Part { seen: games().unwrap(), started_ms: 0, duration_ms: 5_900, continuation: false };
        let json = serde_json::to_string(&part.clone().into_signal(false)).unwrap();
        assert!(!json.contains("steam") && json.contains(r#""durationSeconds":5"#));
        assert_eq!(part.into_signal(true).app_or_site.as_deref(), Some("steam.exe"));
    }

    #[test]
    fn datas_em_iso() {
        assert_eq!(iso_utc(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_utc(951_782_400_123), "2000-02-29T00:00:00.123Z");
        assert_eq!(iso_utc(1_798_761_599_000), "2026-12-31T23:59:59.000Z");
    }
}
