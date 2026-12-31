//! O herói de canto: decide a que ele reage. O desenho e o ritmo das animações ficam na tela (`ui/companion.js`).

use serde::Serialize;

use crate::model::FocusPhase;

/// Voltar à mesma fonte dentro deste intervalo ainda é a mesma distração.
const SAME_VISIT_MS: u64 = 60_000;
/// A partir desta distração no dia, ele perde a paciência.
const INSISTS: u32 = 3;
/// A sincronização pode tirar o foco um pouco antes da hora marcada: ainda é um foco cumprido.
const DONE_SLACK_MS: u64 = 2_000;
/// Um foco que acabou há muito tempo (o computador dormiu) não é comemorado.
const DONE_LATE_MS: u64 = 60_000;
/// Uma reação velha não toca quando a janela abre.
pub const FRESH_MS: u64 = 10_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Act {
    Shake,
    Strike,
    Angry,
    Sad,
    Cheer,
}

/// O que a janela do herói precisa saber.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    /// `focus` ou `break` enquanto o cronômetro corre.
    pub phase: Option<String>,
    pub ends_at: u64,
    pub act: Option<Act>,
    /// Muda a cada reação: é assim que a tela sabe que há uma nova.
    pub seq: u64,
}

#[derive(Debug, Default)]
pub struct Companion {
    act: Option<(Act, u64)>,
    seq: u64,
    place: String,
    seen_ms: u64,
    day: String,
    times: u32,
    focus_until: Option<u64>,
}

impl Companion {
    fn play(&mut self, act: Act, now: u64) {
        self.seq += 1;
        self.act = Some((act, now));
    }

    /// Uma fonte coberta, na janela ou no site. Chamada de novo enquanto continua lá, não repete.
    pub fn distraction(&mut self, place: &str, insisting: bool, day: &str, now: u64) {
        let same = self.place == place && now.saturating_sub(self.seen_ms) < SAME_VISIT_MS;
        self.seen_ms = now;
        if same {
            return;
        }
        self.place = place.into();
        if self.day != day {
            self.day = day.into();
            self.times = 0;
        }
        self.times += 1;
        let act = if insisting || self.times >= INSISTS { Act::Angry } else { Act::Shake };
        self.play(act, now);
    }

    /// "Voltar para a tarefa": ele fecha a janela com um golpe.
    pub fn back(&mut self, now: u64) {
        self.play(Act::Strike, now);
    }

    /// Só um contrato encerrado pela emergência: pausar o cronômetro não é desistir.
    pub fn gave_up(&mut self, now: u64) {
        self.play(Act::Sad, now);
    }

    pub fn follow_focus(&mut self, phase: Option<&FocusPhase>, now: u64) {
        let focus = phase.filter(|phase| now < phase.ends_at && !phase.is_break());
        if let Some(until) = self.focus_until {
            if focus.is_none() && now + DONE_SLACK_MS >= until && now < until + DONE_LATE_MS {
                self.play(Act::Cheer, now);
            }
        }
        self.focus_until = focus.map(|phase| phase.ends_at);
    }

    /// Há um foco cumprido para comemorar agora.
    pub fn celebrating(&self, now: u64) -> bool {
        self.act.is_some_and(|(act, at)| act == Act::Cheer && now.saturating_sub(at) < FRESH_MS)
    }

    /// `moods` desligado: ele só balança a cabeça, sem raiva nem tristeza.
    pub fn view(&self, phase: Option<&FocusPhase>, moods: bool, now: u64) -> View {
        let phase = phase.filter(|phase| now < phase.ends_at);
        let act =
            self.act.filter(|(_, at)| now.saturating_sub(*at) < FRESH_MS).and_then(|(act, _)| match act {
                Act::Angry if !moods => Some(Act::Shake),
                Act::Sad if !moods => None,
                act => Some(act),
            });
        View {
            phase: phase.map(|phase| phase.phase.clone()),
            ends_at: phase.map_or(0, |phase| phase.ends_at),
            act,
            seq: self.seq,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn phase(name: &str, ends_at: u64) -> FocusPhase {
        FocusPhase { phase: name.into(), ends_at, task_name: None }
    }

    fn act(c: &Companion, moods: bool, now: u64) -> Option<Act> {
        c.view(None, moods, now).act
    }

    #[test]
    fn a_mesma_visita_nao_repete_e_a_insistencia_irrita() {
        let mut c = Companion::default();
        c.distraction("a", false, "d1", 0);
        c.distraction("a", false, "d1", 50_000);
        assert_eq!((c.seq, act(&c, true, 50_000)), (1, None));
        c.distraction("b", false, "d1", 60_000);
        assert_eq!(act(&c, true, 60_000), Some(Act::Shake));
        c.distraction("a", false, "d1", 120_000);
        assert_eq!(act(&c, true, 120_000), Some(Act::Angry));
        assert_eq!(act(&c, false, 120_000), Some(Act::Shake));
        c.distraction("b", false, "d2", 200_000);
        assert_eq!(act(&c, true, 200_000), Some(Act::Shake));
    }

    #[test]
    fn comemora_so_o_foco_que_chegou_ao_fim() {
        let mut c = Companion::default();
        let focus = phase("focus", 100_000);
        c.follow_focus(Some(&focus), 0);
        c.follow_focus(None, 40_000);
        assert_eq!(c.seq, 0, "pausado no meio");
        c.follow_focus(Some(&focus), 50_000);
        c.follow_focus(Some(&phase("break", 400_000)), 100_000);
        assert_eq!(act(&c, true, 100_000), Some(Act::Cheer));
        assert!(c.celebrating(105_000) && !c.celebrating(110_000));
        c.follow_focus(None, 400_000);
        assert_eq!(c.seq, 1, "o fim da pausa não é comemorado");
    }

    #[test]
    fn sem_humores_a_tristeza_some() {
        let mut c = Companion::default();
        c.gave_up(0);
        assert_eq!((act(&c, true, 0), act(&c, false, 0)), (Some(Act::Sad), None));
    }
}
