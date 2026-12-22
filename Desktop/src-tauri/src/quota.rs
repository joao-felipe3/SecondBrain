//! Contador da cota diária (Fase 13, item 10). Só informa: quem decide o aviso é o backend.

use crate::model::SyncData;

const DEFAULT_PERCENT: f64 = 80.0;

/// Nome curto para a dica da bandeja; as telas têm o seu em `labels.js`.
fn label(category: &str) -> &str {
    match category {
        "social" => "Redes sociais",
        "short-video" => "Vídeo curto",
        "games" => "Jogos",
        "news" => "Notícias",
        "shopping" => "Compras",
        other => other,
    }
}

/// Os pontos, em ms, em que o backend pode querer avisar: os das regras ou, sem nenhuma, 80% da cota.
fn marks(sync: &SyncData, category: &str) -> Vec<f64> {
    let quota = sync.categories.iter().find(|c| c.id == category).and_then(|c| c.daily_quota_minutes);
    let Some(quota) = quota.filter(|&minutes| minutes > 0.0) else { return Vec::new() };
    let mut percents: Vec<f64> = sync
        .rules
        .iter()
        .filter(|rule| rule.trigger.get("type").and_then(|t| t.as_str()) == Some("dopamine-quota"))
        .filter(|rule| match rule.trigger.get("category").and_then(|c| c.as_str()) {
            Some(own) => own == category,
            None => true,
        })
        .map(|rule| rule.trigger.get("quotaPercent").and_then(|p| p.as_f64()).unwrap_or(DEFAULT_PERCENT))
        .collect();
    if percents.is_empty() {
        percents.push(DEFAULT_PERCENT);
    }
    percents.into_iter().map(|percent| quota * 60_000.0 * percent / 100.0).collect()
}

/// O uso passou por um desses pontos agora: vale mandar a parte da visita já, sem esperar os 5 minutos.
pub fn crossed(sync: &SyncData, category: &str, before_ms: u64, after_ms: u64) -> bool {
    marks(sync, category).iter().any(|&mark| (before_ms as f64) < mark && after_ms as f64 >= mark)
}

/// `Redes sociais 24 de 30 min`, só para quem tem cota.
pub fn tooltip<'a>(rows: impl Iterator<Item = (&'a str, u64, Option<f64>)>) -> String {
    let mut text = String::from("Guardião SecondBrain");
    for (category, used_seconds, quota) in rows {
        let Some(quota) = quota else { continue };
        let line = format!("\n{} {} de {quota} min", label(category), used_seconds / 60);
        // o Windows corta a dica em 127 caracteres
        if text.encode_utf16().count() + line.encode_utf16().count() > 127 {
            break;
        }
        text += &line;
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{block::tests::session, model::Rule};
    use serde_json::json;

    fn with_quota(minutes: Option<f64>) -> SyncData {
        let mut sync = session("focus", 0);
        sync.categories[0].daily_quota_minutes = minutes;
        sync
    }

    #[test]
    fn sem_regra_o_ponto_e_80_por_cento() {
        let sync = with_quota(Some(10.0));
        assert!(!crossed(&sync, "social", 0, 479_999));
        assert!(crossed(&sync, "social", 479_999, 480_000));
        assert!(!crossed(&sync, "social", 480_000, 900_000));
        assert!(!crossed(&with_quota(None), "social", 0, u64::MAX));
    }

    #[test]
    fn regra_da_categoria_ou_geral_troca_o_ponto() {
        let mut sync = with_quota(Some(10.0));
        let rule = |trigger| Rule {
            id: "r".into(),
            name: "r".into(),
            trigger,
            action: json!({}),
            cooldown_minutes: 5.0,
        };
        sync.rules = vec![rule(json!({"type":"dopamine-quota","category":"games","quotaPercent":10}))];
        assert!(!crossed(&sync, "social", 0, 60_000));
        sync.rules.push(rule(json!({"type":"dopamine-quota","quotaPercent":50})));
        assert!(crossed(&sync, "social", 299_999, 300_000));
        assert!(!crossed(&sync, "social", 479_999, 480_000));
    }

    #[test]
    fn a_dica_da_bandeja_cabe_no_limite_do_windows() {
        assert_eq!(
            tooltip([("social", 1_499, Some(30.0)), ("news", 60, None)].into_iter()),
            "Guardião SecondBrain\nRedes sociais 24 de 30 min"
        );
        let many = std::iter::repeat_n(("short-video", 60_000, Some(720.0)), 20);
        assert!(tooltip(many).encode_utf16().count() <= 127);
    }
}
