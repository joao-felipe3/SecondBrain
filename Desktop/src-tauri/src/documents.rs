//! Palavras novas nos arquivos vinculados às tarefas (Fase 15A). O arquivo é lido e contado aqui: para fora vão só a tarefa,
//! o horário e quantas palavras entraram.

use std::{collections::BTreeMap, fs::File, io::Read, path::Path, time::UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::{
    model::{Document, Writing},
    visits::iso_utc,
};

/// De quanto em quanto tempo os arquivos são olhados.
pub const LOOK_MS: u64 = 2 * 60_000;
/// Gravado há menos que isto: o editor ainda pode estar no meio.
const SETTLE_MS: u64 = 5_000;
/// Gravações mais distantes que isto são sessões de escrita diferentes.
const GAP_MS: u64 = 30 * 60_000;
/// O arquivo só conta quando foi gravado: o começo da escrita é estimado por este ritmo.
const WORDS_PER_MINUTE: u64 = 20;
const MIN_LEAD_MS: u64 = 5 * 60_000;
/// Menos que isto é correção, não uma sessão de escrita.
const MIN_WORDS: u64 = 20;
/// Um período não cresce para sempre.
const MAX_PERIOD_MS: u64 = 4 * 3_600_000;
const MAX_FILE_BYTES: u64 = 20 * 1024 * 1024;
/// O texto de dentro de um .docx, aberto. Um arquivo feito para inchar para aqui.
const MAX_TEXT_BYTES: u64 = 64 * 1024 * 1024;

/// O que se sabe de um arquivo: a contagem e o período de escrita, nunca o texto.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Seen {
    modified_ms: u64,
    words: u64,
    period: Option<Period>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Period {
    started_ms: u64,
    last_ms: u64,
    new_words: u64,
}

pub type Memory = BTreeMap<String, Seen>;

/// Só um caminho completo num disco deste computador: um endereço de rede faria o Windows se identificar para outra máquina.
fn is_local(path: &str) -> bool {
    let bytes = path.as_bytes();
    bytes.len() > 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && matches!(bytes[2], b'\\' | b'/')
}

/// Olha os arquivos vinculados. A primeira vez só guarda a contagem: o que já estava escrito não é trabalho novo.
pub fn look(memory: &mut Memory, documents: &[Document], now: u64) -> Vec<Writing> {
    memory.retain(|path, _| documents.iter().any(|d| d.path == *path));
    let mut out = Vec::new();
    for document in documents.iter().filter(|d| is_local(&d.path)) {
        let path = Path::new(&document.path);
        let Some(modified_ms) = modified(path) else { continue };
        let known = memory.get(&document.path);
        if known.is_some_and(|seen| seen.modified_ms == modified_ms)
            || now.saturating_sub(modified_ms) < SETTLE_MS
        {
            continue;
        }
        let Some(words) = count(path) else { continue };
        let Some(seen) = memory.get_mut(&document.path) else {
            memory.insert(document.path.clone(), Seen { modified_ms, words, period: None });
            continue;
        };
        let added = words.saturating_sub(seen.words);
        (seen.modified_ms, seen.words) = (modified_ms, words);
        if added == 0 {
            continue;
        }
        let period = grow(seen.period.take(), modified_ms, added);
        if period.new_words >= MIN_WORDS {
            out.push(Writing {
                client_event_id: format!("escrita-{}-{}", period.started_ms, period.last_ms),
                task_id: document.task_id.clone(),
                started_at: iso_utc(period.started_ms),
                ended_at: iso_utc(period.last_ms),
                new_words: period.new_words,
            });
        }
        seen.period = Some(period);
    }
    out
}

fn grow(open: Option<Period>, at: u64, added: u64) -> Period {
    let near = |p: &Period| at >= p.last_ms && at - p.last_ms <= GAP_MS && at - p.started_ms <= MAX_PERIOD_MS;
    match open.filter(near) {
        Some(period) => Period { last_ms: at, new_words: period.new_words + added, ..period },
        None => {
            let lead = (added * 60_000 / WORDS_PER_MINUTE).clamp(MIN_LEAD_MS, GAP_MS);
            Period { started_ms: at.saturating_sub(lead), last_ms: at, new_words: added }
        }
    }
}

fn modified(path: &Path) -> Option<u64> {
    let info = std::fs::metadata(path).ok().filter(|i| i.is_file() && i.len() <= MAX_FILE_BYTES)?;
    u64::try_from(info.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis()).ok()
}

/// Quantas palavras há no arquivo; `None` para um formato que ele não lê.
fn count(path: &Path) -> Option<u64> {
    let kind = path.extension()?.to_str()?.to_lowercase();
    match kind.as_str() {
        "txt" | "md" | "markdown" | "tex" | "org" | "rst" => {
            Some(words_in(&String::from_utf8_lossy(&std::fs::read(path).ok()?)))
        }
        "docx" => Some(words_in(&plain(&inner(path, "word/document.xml")?))),
        "odt" => Some(words_in(&plain(&inner(path, "content.xml")?))),
        _ => None,
    }
}

fn inner(path: &Path, name: &str) -> Option<String> {
    let mut zip = zip::ZipArchive::new(File::open(path).ok()?).ok()?;
    let mut bytes = Vec::new();
    zip.by_name(name).ok()?.take(MAX_TEXT_BYTES).read_to_end(&mut bytes).ok()?;
    Some(String::from_utf8_lossy(&bytes).into_owned())
}

fn words_in(text: &str) -> u64 {
    text.split_whitespace().filter(|word| word.chars().any(char::is_alphanumeric)).count() as u64
}

/// O texto de um XML de documento. Só parágrafo, tabulação e quebra separam palavras: o Word parte uma palavra em vários pedaços.
fn plain(xml: &str) -> String {
    let mut out = String::with_capacity(xml.len() / 4);
    let mut hidden = false;
    for piece in xml.split('<').skip(1) {
        let (tag, text) = piece.split_once('>').unwrap_or((piece, ""));
        let name = tag.trim_start_matches('/').split([' ', '/', '\n']).next().unwrap_or_default();
        match name {
            "w:p" | "w:tab" | "w:br" | "text:p" | "text:h" | "text:s" | "text:tab" | "text:line-break" => {
                out.push(' ');
            }
            // texto apagado com o controle de alterações, e código de campo
            "w:delText" | "w:instrText" => hidden = !tag.starts_with('/') && !tag.ends_with('/'),
            _ => {}
        }
        if !hidden {
            out.push_str(text);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{io::Write, path::PathBuf, time::Duration};

    const MIN: u64 = 60_000;
    const T0: u64 = 1_700_000_000_000;

    struct Folder(PathBuf);
    impl Folder {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("guardian-docs-{name}-{}", std::process::id()));
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
        /// Grava o arquivo como se fosse na hora `at`.
        fn write(&self, name: &str, bytes: &[u8], at: u64) -> Document {
            let path = self.0.join(name);
            let mut file = File::create(&path).unwrap();
            file.write_all(bytes).unwrap();
            file.set_modified(UNIX_EPOCH + Duration::from_millis(at)).unwrap();
            Document { path: path.to_str().unwrap().into(), task_id: "t1".into() }
        }
        fn words(&self, n: usize, at: u64) -> Document {
            self.write("a.md", "palavra ".repeat(n).as_bytes(), at)
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn zipped(name: &str, xml: &str) -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        zip.start_file(name, zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(xml.as_bytes()).unwrap();
        zip.finish().unwrap().into_inner()
    }

    #[cfg(windows)]
    #[test]
    fn o_que_ja_estava_escrito_nao_conta_e_o_periodo_cresce() {
        let (folder, mut memory) = (Folder::new("cresce"), Memory::new());
        let docs = [folder.words(500, T0)];
        assert!(look(&mut memory, &docs, T0 + MIN).is_empty());

        folder.words(700, T0 + 60 * MIN);
        let out = look(&mut memory, &docs, T0 + 61 * MIN);
        assert_eq!((out.len(), out[0].new_words), (1, 200));
        assert_eq!(out[0].started_at, iso_utc(T0 + 50 * MIN), "200 palavras a 20 por minuto");
        assert!(look(&mut memory, &docs, T0 + 62 * MIN).is_empty(), "sem gravar de novo, nada novo");

        folder.words(750, T0 + 80 * MIN);
        let out = look(&mut memory, &docs, T0 + 81 * MIN);
        assert_eq!((out[0].new_words, out[0].started_at.clone()), (250, iso_utc(T0 + 50 * MIN)));

        // muito depois é outra sessão, e apagar não conta
        folder.words(600, T0 + 300 * MIN);
        assert!(look(&mut memory, &docs, T0 + 301 * MIN).is_empty());
        folder.words(1_600, T0 + 400 * MIN);
        let out = look(&mut memory, &docs, T0 + 401 * MIN);
        assert_eq!((out[0].new_words, out[0].started_at.clone()), (1_000, iso_utc(T0 + 370 * MIN)));
    }

    #[cfg(windows)]
    #[test]
    fn correcao_pequena_arquivo_recente_e_vinculo_removido() {
        let (folder, mut memory) = (Folder::new("pequena"), Memory::new());
        let docs = [folder.words(10, T0)];
        look(&mut memory, &docs, T0 + MIN);
        folder.words(20, T0 + 10 * MIN);
        assert!(look(&mut memory, &docs, T0 + 10 * MIN + 1_000).is_empty(), "o editor pode estar gravando");
        assert_eq!(memory[&docs[0].path].words, 10);
        assert!(look(&mut memory, &docs, T0 + 11 * MIN).is_empty(), "10 palavras são uma correção");
        folder.words(35, T0 + 15 * MIN);
        assert_eq!(look(&mut memory, &docs, T0 + 16 * MIN)[0].new_words, 25, "mas elas somam");
        look(&mut memory, &[], T0 + 20 * MIN);
        assert!(memory.is_empty());
    }

    #[test]
    fn conta_as_palavras_de_docx_e_odt() {
        let folder = Folder::new("formatos");
        let docx = r#"<?xml version="1.0"?><w:document><w:body><w:p w:id="1"><w:r><w:t>Era u</w:t></w:r><w:r><w:t>ma vez</w:t></w:r><w:r><w:delText>nada disto</w:delText></w:r></w:p><w:p/><w:p><w:r><w:instrText>PAGE</w:instrText><w:t>fim</w:t><w:tab/><w:t>mesmo -</w:t></w:r></w:p></w:body></w:document>"#;
        let odt =
            r#"<office:text><text:h>Título</text:h><text:p>duas<text:s/>palavras</text:p></office:text>"#;
        let path = |name: &str, bytes: &[u8]| folder.write(name, bytes, T0).path;
        let count = |path: String| count(Path::new(&path));
        assert_eq!(count(path("a.docx", &zipped("word/document.xml", docx))), Some(5));
        assert_eq!(count(path("a.odt", &zipped("content.xml", odt))), Some(3));
        assert_eq!(count(path("quebrado.docx", b"nada")), None);
        assert_eq!(count(path("a.exe", b"uma duas")), None);
    }

    #[test]
    fn so_le_arquivo_deste_computador() {
        assert!(is_local(r"C:\Textos\a.md") && is_local("d:/a.md"));
        for path in [r"\\servidor\pasta\a.md", "//servidor/a.md", "a.md", "https://exemplo.com/a", "C:"] {
            assert!(!is_local(path), "{path}");
        }
    }
}
