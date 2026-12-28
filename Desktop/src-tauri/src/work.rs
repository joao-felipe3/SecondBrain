//! Trabalho nas tarefas (Fase 15A): reconhece na frente o que a pessoa vinculou a uma tarefa e junta o uso em períodos.
//! Tudo aqui dentro: para fora vão só a tarefa, a duração e o horário.

use crate::{
    bridge::Browser,
    matcher::{has_words, same_app, same_domain, Front},
    model::{WorkLink, WorkSpan},
    visits::iso_utc,
};

/// Sair por até isto (consultar algo, responder uma mensagem) continua o mesmo período.
const AWAY_MS: u64 = 5 * 60_000;
/// Outra tarefa na frente por menos que isto é só uma passagem.
const SWITCH_MS: u64 = 60_000;
/// Sem leitura por mais que isto: o computador dormiu, e o intervalo não foi uso.
const GAP_MS: u64 = 10_000;
/// Menos que isto não vira pergunta.
const MIN_ACTIVE_MS: u64 = 5 * 60_000;
/// O período em andamento é mandado de tempos em tempos: desligar o computador não perde o dia.
const REPORT_MS: u64 = 5 * 60_000;
/// Um período não cresce para sempre.
const MAX_SPAN_MS: u64 = 4 * 3_600_000;
/// Sem teclado nem mouse por este tempo, a pessoa não está mais ali.
pub const IDLE_MS: u64 = 5 * 60_000;
/// Nome de pasta mais curto que isto aparece em qualquer título.
const MIN_FOLDER_NAME: usize = 3;

/// O quanto um vínculo casa com a janela; o mais específico vence.
fn score(link: &WorkLink, exe: &str, title: &str, host: &str, browser: bool) -> Option<usize> {
    let value = link.value.trim().to_lowercase();
    if value.is_empty() {
        return None;
    }
    match link.kind.as_str() {
        "site" => (browser && same_domain(host, &value)).then_some(1_000 + value.len()),
        "app" => same_app(exe, &value).then_some(1),
        // o título de uma página não diz em que pasta a pessoa trabalha
        "folder" if !browser => {
            let path = value.replace('/', "\\");
            if has_words(&title.replace('/', "\\"), &path) {
                return Some(1_000 + path.len());
            }
            let name = path.rsplit('\\').next().unwrap_or_default();
            (name.chars().count() >= MIN_FOLDER_NAME && has_words(title, name)).then_some(100)
        }
        _ => None,
    }
}

/// A tarefa vinculada ao que está na frente. Empate entre duas tarefas não é de nenhuma.
pub fn task_in_front(links: &[WorkLink], front: &Front) -> Option<String> {
    let (exe, title) = (front.exe.to_lowercase(), front.title.to_lowercase());
    let host = front.host.unwrap_or_default().to_lowercase();
    let browser = Browser::from_exe(&exe).is_some();
    let mut best: Option<(usize, &str)> = None;
    let mut tied = false;
    for link in links {
        let Some(points) = score(link, &exe, &title, &host, browser) else { continue };
        match best {
            Some((top, _)) if points < top => {}
            Some((top, task)) if points == top => tied |= task != link.task_id,
            _ => {
                best = Some((points, &link.task_id));
                tied = false;
            }
        }
    }
    best.filter(|_| !tied).map(|(_, task)| task.to_string())
}

#[derive(Debug)]
struct Span {
    task: String,
    started_ms: u64,
    last_ms: u64,
    active_ms: u64,
    reported_ms: u64,
}

impl Span {
    fn new(task: String, now: u64) -> Self {
        Self { task, started_ms: now, last_ms: now, active_ms: 0, reported_ms: 0 }
    }

    /// `fresh`: a leitura anterior também era desta tarefa, e não houve buraco no meio.
    fn seen(&mut self, now: u64, fresh: bool) {
        if fresh {
            self.active_ms += now - self.last_ms;
        }
        self.last_ms = now;
    }

    fn report(&mut self) -> Option<WorkSpan> {
        if self.active_ms < MIN_ACTIVE_MS || self.active_ms == self.reported_ms {
            return None;
        }
        self.reported_ms = self.active_ms;
        Some(WorkSpan {
            client_event_id: format!("trabalho-{}-{}", self.started_ms, self.last_ms),
            task_id: self.task.clone(),
            started_at: iso_utc(self.started_ms),
            ended_at: iso_utc(self.last_ms),
            active_seconds: self.active_ms / 1000,
        })
    }
}

/// Um período aberto por vez, porque a pessoa só está numa janela.
#[derive(Debug, Default)]
pub struct Work {
    open: Option<Span>,
    /// Outra tarefa que apareceu na frente e ainda pode ser só uma passagem.
    next: Option<Span>,
    last_tick_ms: Option<u64>,
}

impl Work {
    pub fn observe(&mut self, now: u64, task: Option<String>) -> Vec<WorkSpan> {
        let last_tick = self.last_tick_ms.replace(now);
        let mut out = Vec::new();
        // relógio que voltou: o período não tem mais como ser medido
        if last_tick.is_some_and(|last| now < last) {
            out.extend(self.close());
        }
        let near = last_tick.is_some_and(|last| now >= last && now - last <= GAP_MS);
        let ended = |span: &Span| now - span.last_ms > AWAY_MS || now - span.started_ms > MAX_SPAN_MS;
        if self.open.as_ref().is_some_and(ended) {
            out.extend(self.open.take().and_then(|mut span| span.report()));
        }

        let Some(task) = task else { return out };
        let fresh = |span: &Span| near && last_tick == Some(span.last_ms);
        match &mut self.open {
            Some(span) if span.task == task => {
                let fresh = fresh(span);
                span.seen(now, fresh);
                self.next = None;
                if span.active_ms - span.reported_ms >= REPORT_MS {
                    out.extend(span.report());
                }
            }
            open => {
                let mut span = self
                    .next
                    .take()
                    .filter(|next| next.task == task && now - next.last_ms <= AWAY_MS)
                    .unwrap_or_else(|| Span::new(task, now));
                let fresh = fresh(&span);
                span.seen(now, fresh);
                if open.is_none() || span.active_ms >= SWITCH_MS {
                    out.extend(open.take().and_then(|mut old| old.report()));
                    *open = Some(span);
                } else {
                    self.next = Some(span);
                }
            }
        }
        out
    }

    /// Termina o período aberto: pausa, cronômetro ligado ou saída do programa.
    pub fn close(&mut self) -> Option<WorkSpan> {
        self.next = None;
        self.open.take().and_then(|mut span| span.report())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn link(kind: &str, value: &str, task: &str) -> WorkLink {
        WorkLink { kind: kind.into(), value: value.into(), task_id: task.into() }
    }

    fn found(links: &[WorkLink], exe: &str, title: &str, host: Option<&str>) -> Option<String> {
        task_in_front(links, &Front { exe, title, host, ..Default::default() })
    }

    /// Uma leitura por segundo, de `from` até `to`, inclusive.
    fn run(work: &mut Work, from: u64, to: u64, task: Option<&str>) -> Vec<WorkSpan> {
        (from..=to).flat_map(|s| work.observe(s * 1000, task.map(str::to_string))).collect()
    }

    #[test]
    fn reconhece_pasta_programa_e_site() {
        let links = [
            link("folder", r"C:\Projetos\MeuApp", "pasta"),
            link("app", "blender.exe", "programa"),
            link("site", "exemplo.com", "site"),
        ];
        let task = |exe, title, host| found(&links, exe, title, host);
        assert_eq!(task("Code.exe", "main.rs - MeuApp - Visual Studio Code", None).as_deref(), Some("pasta"));
        assert_eq!(task("notepad++.exe", r"C:\projetos\meuapp\a.txt", None).as_deref(), Some("pasta"));
        assert_eq!(task("Code.exe", "main.rs - MeuAppVelho", None), None);
        assert_eq!(task("Blender.exe", "cena", None).as_deref(), Some("programa"));
        assert_eq!(task("chrome.exe", "", Some("docs.exemplo.com")).as_deref(), Some("site"));
        assert_eq!(task("chrome.exe", "MeuApp no GitHub", Some("github.com")), None);
        assert_eq!(task("explorer.exe", "Downloads", None), None);
    }

    #[test]
    fn o_mais_especifico_vence_e_o_empate_nao_e_de_ninguem() {
        let links = [
            link("app", "code.exe", "geral"),
            link("folder", r"C:\a\site", "um"),
            link("folder", r"D:\b\site", "dois"),
        ];
        assert_eq!(found(&links, "code.exe", "x - site", None), None);
        assert_eq!(found(&links, "code.exe", r"D:\b\site\x", None).as_deref(), Some("dois"));
        assert_eq!(found(&links, "code.exe", "outra coisa", None).as_deref(), Some("geral"));
        assert_eq!(found(&[link("folder", r"C:\ui", "x")], "code.exe", "a - ui", None), None);
    }

    #[test]
    fn junta_visitas_proximas_e_so_conta_o_uso() {
        let mut work = Work::default();
        assert!(run(&mut work, 0, 240, Some("a")).is_empty());
        assert!(run(&mut work, 241, 400, None).is_empty());
        let out = run(&mut work, 401, 600, Some("a"));
        assert_eq!(out.len(), 1, "manda a primeira parte aos 5 minutos de uso");
        let last = work.close().unwrap();
        assert_eq!(last.active_seconds, 240 + 199);
        assert_eq!((last.started_at, last.ended_at), (iso_utc(0), iso_utc(600_000)));
    }

    #[test]
    fn termina_depois_de_cinco_minutos_fora() {
        let mut work = Work::default();
        run(&mut work, 0, 400, Some("a"));
        let out = run(&mut work, 401, 800, None);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].ended_at, iso_utc(400_000));
        assert!(work.close().is_none());
        run(&mut work, 1_000, 1_200, Some("a"));
        assert!(work.close().is_none(), "pouco uso não vira pergunta");
    }

    #[test]
    fn passar_por_outra_tarefa_nao_corta_mas_ficar_nela_troca() {
        let mut work = Work::default();
        run(&mut work, 0, 200, Some("a"));
        run(&mut work, 201, 230, Some("b"));
        run(&mut work, 231, 299, Some("a"));
        assert_eq!(work.open.as_ref().unwrap().active_ms, 268_000);
        run(&mut work, 300, 400, Some("a"));
        let out = run(&mut work, 401, 800, Some("b"));
        assert_eq!(out.iter().map(|s| s.task_id.as_str()).collect::<Vec<_>>(), ["a", "b"]);
        assert_eq!(out[0].ended_at, iso_utc(400_000));
        assert_eq!(out[1].started_at, iso_utc(401_000));
    }

    #[test]
    fn dormir_ou_mexer_no_relogio_nao_vira_trabalho() {
        let mut work = Work::default();
        run(&mut work, 0, 400, Some("a"));
        let out = work.observe(9_000_000, Some("a".into()));
        assert_eq!((out.len(), out[0].active_seconds), (1, 400));
        assert_eq!(work.open.as_ref().unwrap().started_ms, 9_000_000);
        assert!(work.observe(1_000, Some("a".into())).is_empty());
        assert_eq!(work.open.as_ref().unwrap().started_ms, 1_000);
    }

    #[test]
    fn um_periodo_longo_e_fechado_e_segue_em_outro() {
        let mut work = Work::default();
        let out = run(&mut work, 0, 4 * 3_600 + 600, Some("a"));
        let starts: std::collections::HashSet<_> = out.iter().map(|s| s.started_at.clone()).collect();
        assert_eq!(starts.len(), 2);
    }

    #[test]
    fn so_a_tarefa_a_duracao_e_o_horario_saem() {
        let mut work = Work::default();
        run(&mut work, 0, 299, Some("t1"));
        let out = run(&mut work, 300, 300, Some("t1"));
        assert_eq!(
            serde_json::to_string(&out[0]).unwrap(),
            r#"{"clientEventId":"trabalho-0-300000","taskId":"t1","startedAt":"1970-01-01T00:00:00.000Z","endedAt":"1970-01-01T00:05:00.000Z","activeSeconds":300}"#
        );
    }
}
