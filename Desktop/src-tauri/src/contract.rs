//! Quebras de um contrato de foco (Fase 13, item 17). Só percebe e registra: fechar o Guardião, tirar a extensão, mexer
//! no relógio ou pausar continua sempre possível.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::{
    bridge::Browser,
    model::{Contract, ContractEvent},
    visits::iso_utc,
};

/// Fechado ou pausado por menos que isto não é quebra: pode ter sido um clique errado.
pub const TOLERANCE_MS: u64 = 60_000;
/// Com o navegador na frente. A extensão dá sinal a cada 30 s, então isto não é uma demora.
const EXTENSION_OFF_MS: u64 = 120_000;
/// Um acerto automático do relógio é bem menor que isto.
const CLOCK_JUMP_MS: u64 = 120_000;
const SAVE_EVERY_MS: u64 = 15_000;
/// Entre duas leituras seguidas da janela; mais que isto, o computador dormiu ou outra janela ficou na frente.
const NEXT_LOOK_MS: u64 = 5_000;

/// Os relógios do computador numa mesma hora.
#[derive(Debug, Clone, Copy, Default)]
pub struct Pulse {
    /// O relógio que a pessoa vê e pode mudar.
    pub now: u64,
    /// Desde que o Windows ligou, com o tempo dormindo.
    pub uptime: u64,
    /// Desde que o Windows ligou, sem o tempo dormindo.
    pub awake: u64,
    /// Muda a cada entrada no Windows.
    pub session: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Watch {
    contract: Contract,
    now: u64,
    awake: u64,
    session: u64,
}

/// O que precisa sobreviver a fechar o Guardião.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Memory {
    /// Encerrado pela emergência, talvez sem o backend saber ainda.
    #[serde(default)]
    ended: Option<String>,
    #[serde(default)]
    watch: Option<Watch>,
}

#[derive(Debug, Default)]
pub struct Watcher {
    memory: Memory,
    started: bool,
    last: Option<Pulse>,
    /// O contrato de que falam os campos abaixo.
    contract_id: String,
    paused_since: Option<u64>,
    /// Navegadores em que a extensão respondeu durante este contrato.
    seen: Vec<Browser>,
    missing: Option<Missing>,
    reported: HashSet<String>,
}

#[derive(Debug)]
struct Missing {
    browser: Browser,
    last_ms: u64,
    total_ms: u64,
}

pub fn event(
    contract: &Contract,
    kind: &str,
    detail: &str,
    at: u64,
    reason: Option<String>,
) -> ContractEvent {
    ContractEvent {
        client_event_id: format!("contrato-{}-{kind}{detail}", contract.id),
        contract_id: contract.id.clone(),
        kind: kind.into(),
        occurred_at: iso_utc(at),
        reason,
    }
}

impl Watcher {
    pub fn new(memory: Memory) -> Self {
        Self { memory, ..Default::default() }
    }

    pub fn memory(&self) -> &Memory {
        &self.memory
    }

    pub fn is_ended(&self, id: &str) -> bool {
        self.memory.ended.as_deref() == Some(id)
    }

    pub fn end(&mut self, contract: &Contract) {
        self.memory = Memory { ended: Some(contract.id.clone()), watch: None };
    }

    /// Saída pelo menu: a quebra já foi registrada, e reabrir não registra outra.
    pub fn forget_watch(&mut self) {
        self.memory.watch = None;
    }

    fn follow(&mut self, contract: &Contract) {
        if self.contract_id != contract.id {
            self.contract_id = contract.id.clone();
            self.paused_since = None;
            self.seen.clear();
            self.missing = None;
            self.reported.clear();
        }
    }

    /// Uma vez por contrato: a quebra é o fato, não cada segundo dela.
    fn once(&mut self, event: ContractEvent) -> Option<ContractEvent> {
        self.reported.insert(event.client_event_id.clone()).then_some(event)
    }

    /// A cada segundo. Na primeira vez, confere se o Guardião ficou fechado; depois, se o relógio andou como devia.
    /// O segundo valor diz se a memória mudou e precisa ir para o disco.
    pub fn pulse(&mut self, contract: Option<&Contract>, pulse: Pulse) -> (Vec<ContractEvent>, bool) {
        let mut events = Vec::new();
        let mut changed = false;
        if !self.started {
            self.started = true;
            if let Some(watch) = self.memory.watch.take() {
                changed = true;
                events.extend(closed(&watch, pulse));
            }
        }
        if let Some(last) = self.last.replace(pulse) {
            let real = pulse.uptime.saturating_sub(last.uptime);
            let jump = pulse.now.abs_diff(last.now.saturating_add(real));
            if let Some(contract) = contract.filter(|c| jump > CLOCK_JUMP_MS && c.holds(last.now)) {
                events.push(event(contract, "clock-changed", &format!("-{}", last.now), last.now, None));
            }
        }
        match contract.filter(|c| c.holds(pulse.now)) {
            Some(contract) => {
                let fresh = self.memory.watch.as_ref().is_some_and(|w| {
                    w.contract == *contract && pulse.awake.saturating_sub(w.awake) < SAVE_EVERY_MS
                });
                if !fresh {
                    changed = true;
                    let Pulse { now, awake, session, .. } = pulse;
                    self.memory.watch = Some(Watch { contract: contract.clone(), now, awake, session });
                }
            }
            None => changed |= self.memory.watch.take().is_some(),
        }
        (events, changed)
    }

    /// Pausado aqui ou no app, com o contrato valendo.
    pub fn pause(&mut self, contract: &Contract, paused: bool, now: u64) -> Option<ContractEvent> {
        self.follow(contract);
        if !paused {
            self.paused_since = None;
            return None;
        }
        let since = *self.paused_since.get_or_insert(now);
        if now.saturating_sub(since) < TOLERANCE_MS {
            return None;
        }
        self.once(event(contract, "paused", "", since, None))
    }

    /// Um navegador na frente durante o contrato. Se ele nunca teve a extensão, só o aviso de sempre aparece.
    pub fn browser(
        &mut self,
        contract: &Contract,
        browser: Browser,
        alive: bool,
        now: u64,
    ) -> Option<ContractEvent> {
        self.follow(contract);
        if alive {
            self.missing = None;
            if !self.seen.contains(&browser) {
                self.seen.push(browser);
            }
            return None;
        }
        if !self.seen.contains(&browser) {
            return None;
        }
        let missing = self.missing.take().filter(|m| m.browser == browser);
        let mut missing = missing.unwrap_or(Missing { browser, last_ms: now, total_ms: 0 });
        let step = now.saturating_sub(missing.last_ms);
        missing.total_ms += if step <= NEXT_LOOK_MS { step } else { 0 };
        missing.last_ms = now;
        let gone = missing.total_ms >= EXTENSION_OFF_MS;
        self.missing = Some(missing);
        if !gone {
            return None;
        }
        self.once(event(
            contract,
            "extension-off",
            &format!("-{}", browser.label().to_lowercase()),
            now,
            None,
        ))
    }
}

/// O Guardião ficou fechado com o Windows aberto e acordado? Desligar ou reiniciar o computador não é quebra.
fn closed(watch: &Watch, pulse: Pulse) -> Option<ContractEvent> {
    let same_session = pulse.session == watch.session && pulse.awake >= watch.awake;
    let inside = pulse.now.min(watch.contract.ends_at).saturating_sub(watch.now);
    if !same_session || (pulse.awake - watch.awake).min(inside) < TOLERANCE_MS {
        return None;
    }
    Some(event(&watch.contract, "client-closed", &format!("-{}", watch.now), watch.now, None))
}

#[cfg(test)]
pub mod tests {
    use super::*;

    const MIN: u64 = 60_000;

    pub fn contract(starts_at: u64, ends_at: u64) -> Contract {
        Contract {
            id: "c1".into(),
            starts_at,
            ends_at,
            categories: vec!["social".into(), "games".into()],
            app_action: crate::model::AppAction::Minimize,
        }
    }

    fn at(now: u64) -> Pulse {
        Pulse { now, uptime: now, awake: now, session: 1 }
    }

    fn kinds(events: Vec<ContractEvent>) -> Vec<String> {
        events.into_iter().map(|e| e.kind).collect()
    }

    /// Abre de novo com a memória que ficou no disco.
    fn reopened(at_close: u64, pulse: Pulse) -> Vec<ContractEvent> {
        let c = contract(0, 60 * MIN);
        let mut watcher = Watcher::default();
        assert!(watcher.pulse(Some(&c), at(at_close)).1);
        Watcher::new(watcher.memory().clone()).pulse(Some(&c), pulse).0
    }

    #[test]
    fn fechado_com_o_computador_ligado_e_quebra() {
        let events = reopened(5 * MIN, at(15 * MIN));
        assert_eq!((events[0].kind.as_str(), events.len()), ("client-closed", 1));
        assert_eq!(events[0].occurred_at, iso_utc(5 * MIN));
        assert_eq!(reopened(5 * MIN, at(5 * MIN + 30_000)), []);
        // reabriu só depois do fim: ainda ficou fechado durante o contrato
        assert_eq!(reopened(5 * MIN, at(90 * MIN)).len(), 1);
        // fechou quando já estava acabando
        assert_eq!(reopened(60 * MIN - 10_000, at(90 * MIN)), []);
    }

    #[test]
    fn desligar_reiniciar_ou_dormir_nao_e_quebra() {
        let off = Pulse { session: 2, ..at(15 * MIN) };
        assert_eq!(reopened(5 * MIN, off), []);
        let restarted = Pulse { uptime: 1_000, awake: 1_000, ..at(15 * MIN) };
        assert_eq!(reopened(5 * MIN, restarted), []);
        let slept = Pulse { awake: 5 * MIN + 20_000, ..at(15 * MIN) };
        assert_eq!(reopened(5 * MIN, slept), []);
    }

    #[test]
    fn mexer_no_relogio_e_quebra_e_dormir_nao() {
        let c = contract(0, 60 * MIN);
        let mut watcher = Watcher::default();
        watcher.pulse(Some(&c), at(MIN));
        let slept = Pulse { now: 20 * MIN, uptime: 20 * MIN, awake: MIN, session: 1 };
        assert_eq!(watcher.pulse(Some(&c), slept).0, []);
        // adiantou para depois do fim: vale a hora em que o contrato ainda corria
        let ahead = Pulse { now: 120 * MIN, uptime: 20 * MIN + 1_000, ..slept };
        let events = watcher.pulse(Some(&c), ahead).0;
        assert_eq!(events[0].occurred_at, iso_utc(20 * MIN));
        assert_eq!(kinds(events), ["clock-changed"]);
        // fora do contrato, o relógio não interessa
        let back = Pulse { now: 30 * MIN, uptime: 20 * MIN + 2_000, ..slept };
        assert_eq!(watcher.pulse(Some(&c), back).0, []);
        // e para trás também conta
        let behind = Pulse { now: 5 * MIN, uptime: 20 * MIN + 3_000, ..slept };
        assert_eq!(kinds(watcher.pulse(Some(&c), behind).0), ["clock-changed"]);
    }

    #[test]
    fn grava_de_vez_em_quando_e_limpa_no_fim() {
        let c = contract(0, 10 * MIN);
        let mut watcher = Watcher::default();
        let saves = (0..60).filter(|s| watcher.pulse(Some(&c), at(s * 1_000)).1).count();
        assert_eq!(saves, 4);
        assert!(watcher.pulse(Some(&c), at(10 * MIN)).1);
        assert_eq!(watcher.memory(), &Memory::default());
    }

    #[test]
    fn pausa_longa_e_quebra_uma_vez_so() {
        let c = contract(0, 60 * MIN);
        let mut watcher = Watcher::default();
        assert_eq!(watcher.pause(&c, true, 0), None);
        assert_eq!(watcher.pause(&c, false, 50_000), None);
        assert_eq!(watcher.pause(&c, true, 55_000), None);
        let event = watcher.pause(&c, true, 55_000 + TOLERANCE_MS).unwrap();
        assert_eq!((event.kind.as_str(), event.occurred_at), ("paused", iso_utc(55_000)));
        assert_eq!(watcher.pause(&c, true, 10 * MIN), None);
    }

    #[test]
    fn extensao_que_some_e_quebra_e_a_que_nunca_existiu_nao() {
        let c = contract(0, 600 * MIN);
        let mut watcher = Watcher::default();
        let mut look = |browser, alive, from: u64, to: u64| {
            (from..=to).filter_map(|s| watcher.browser(&c, browser, alive, s * 1_000)).collect::<Vec<_>>()
        };
        assert_eq!(look(Browser::Edge, false, 0, 300), []);
        look(Browser::Chrome, true, 301, 302);
        assert_eq!(look(Browser::Chrome, false, 303, 400), []);
        // depois de dormir, a contagem não anda pelo tempo parado
        assert_eq!(look(Browser::Chrome, false, 5_000, 5_010), []);
        assert_eq!(look(Browser::Chrome, true, 5_011, 5_011), []);
        let events = look(Browser::Chrome, false, 5_012, 5_400);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].client_event_id, "contrato-c1-extension-off-chrome");
    }
}
