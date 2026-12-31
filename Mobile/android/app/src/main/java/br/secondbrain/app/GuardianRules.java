package br.secondbrain.app;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Quando mostrar a tela da intenção no celular (ADR-045), na mesma ordem do Guardião do computador: trava das fontes,
 * contrato, escalada dura, sessão do cronômetro, escalada leve e regra. Não depende do Android, para ser testada
 * sozinha.
 */
final class GuardianRules {

    /** O começo do que está na frente quando é um site, e não um app. */
    static final String SITE = "site:";
    static final String CONTRACT = "contract";
    static final String LOCK = "lock";
    /** Tempo Protegido (Fase 20, Item 26). A tela só diz que o horário está reservado. */
    static final String PROTECTED = "protected";
    static final String ESCALATION_WARN = "escalation-warn";
    static final String ESCALATION_SOFT = "escalation-soft";
    static final String ESCALATION_HARD = "escalation-hard";

    private static final long ESCALATION_PASS_MS = 15 * 60_000;
    private static final long DAY_MS = 24 * 60 * 60_000;

    /** O que a lista conhece pelo site, o celular conhece pelo app. */
    private static final Map<String, List<String>> APPS = new HashMap<>();

    static {
        app("instagram.com", "com.instagram.android", "com.instagram.lite");
        app("facebook.com", "com.facebook.katana", "com.facebook.lite");
        app("x.com", "com.twitter.android");
        app("twitter.com", "com.twitter.android");
        app("reddit.com", "com.reddit.frontpage");
        app("threads.net", "com.instagram.barcelona");
        app("tiktok.com", "com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go");
        app("kwai.com", "com.kwai.video", "com.kwai.kuaishou.video.live");
        app("youtube.com", "com.google.android.youtube");
        app("twitch.tv", "tv.twitch.android.app");
        app("g1.globo.com", "com.globo.g1.g1");
        app("uol.com.br", "br.com.uol.noticias");
        app("cnnbrasil.com.br", "br.com.cnnbrasil.app");
        app("shopee.com.br", "com.shopee.br");
        app("mercadolivre.com.br", "com.mercadolibre");
        app("aliexpress.com", "com.alibaba.aliexpresshd");
        app("amazon.com.br", "com.amazon.mShop.android.shopping");
    }

    private static void app(String domain, String... packages) {
        APPS.put(domain, Arrays.asList(packages));
    }

    /** A tela a mostrar. */
    static final class Cover {

        /** Nulo num app que só está na lista da Pausa Limpa. */
        String category;
        String message;
        /** Nulo quando é uma regra. */
        String phase;
        String ruleId;
        String contractId;
        /** Onde a escolha fica guardada. */
        String key;
        /** Até quando "deixar passar" e "voltar" calam a tela. */
        long passUntil;
        /** Sem "deixar passar": as saídas são voltar, um passe e a emergência. */
        boolean hard;
        /** Só na trava: `{id, name, minutes}`. */
        JSONArray passes = new JSONArray();
        String freeRewardId;
        /** `focus` ou `contract`: o passe fica guardado. */
        String heldBy;

        JSONObject json() {
            try {
                return new JSONObject()
                    .put("message", message)
                    .put("phase", phase)
                    .put("hard", hard)
                    .put("passes", passes)
                    .put("freeRewardId", freeRewardId)
                    .put("heldBy", heldBy);
            } catch (JSONException impossible) {
                throw new IllegalStateException(impossible);
            }
        }
    }

    private GuardianRules() {}

    /** O que pode entrar no caminho de um endereço. Sem login, o usuário é `default-user`. */
    static boolean safeId(String id) {
        return id != null && id.matches("[A-Za-z0-9_-]+");
    }

    static Cover cover(JSONObject sync, String packageName, long now, int tz, GuardianMemory memory) {
        if (sync == null || packageName == null || !sync.optBoolean("active")) {
            return null;
        }
        String category = categoryOf(sync, packageName);
        boolean fixed = listed(sync.optJSONArray("fixedAllowlist"), packageName);

        // a lista de ignorados da pessoa não abre a fonte que ela mesma trancou
        Cover locked = fixed ? null : locked(sync, packageName, category, now, memory);
        if (locked != null) return locked.key == null ? null : locked;
        if (listed(sync.optJSONArray("ignored"), packageName)) return null;

        JSONObject session = softPhase(sync, now);
        boolean pause = session != null && "break".equals(session.optString("phase"));
        if (category == null && !(pause && domainListed(sync.optJSONArray("breakDomains"), packageName))) return null;

        JSONObject contract = contractAt(sync, now, memory);
        if (contract != null && !fixed && contains(contract.optJSONArray("categories"), category)) {
            Cover cover = phase(sync, category, CONTRACT, session, contract.optLong("endsAt"), packageName);
            cover.contractId = contract.optString("id");
            cover.hard = true;
            return cover;
        }

        String escalated = fixed || category == null ? null : escalation(sync, category, now, tz, memory);
        long dayEnd = ((now - tz * 60_000L) / DAY_MS + 1) * DAY_MS + tz * 60_000L;
        if (ESCALATION_HARD.equals(escalated)) {
            Cover cover = phase(sync, category, ESCALATION_HARD, session, dayEnd, packageName);
            cover.hard = true;
            return cover;
        }
        long reservedUntil = protectedUntil(sync, now);
        if (reservedUntil > now && !fixed && category != null) {
            Cover cover = phase(sync, category, PROTECTED, null, reservedUntil, packageName);
            cover.key = "protected:" + category;
            cover.passUntil = Math.min(reservedUntil, now + ESCALATION_PASS_MS);
            return memory.quiet(cover.key, now) ? null : cover;
        }
        if (session != null) {
            String name = pause ? "break" : "focus";
            Cover cover = phase(sync, category, name, session, session.optLong("endsAt"), packageName);
            return memory.quiet(cover.key, now) ? null : cover;
        }
        if (escalated != null) {
            Cover cover = phase(sync, category, escalated, null, now + ESCALATION_PASS_MS, packageName);
            cover.key = "esc:" + category;
            return memory.quiet(cover.key, now) ? null : cover;
        }

        JSONObject rule = ruleFor(sync, category);
        if (rule == null || !mayIntervene(sync, now)) return null;
        Cover cover = new Cover();
        cover.category = category;
        cover.message = messageOf(rule);
        cover.ruleId = rule.optString("id");
        cover.key = cover.ruleId;
        cover.passUntil = now + (long) (Math.max(0, rule.optDouble("cooldownMinutes", 0)) * 60_000);
        return memory.quiet(cover.key, now) ? null : cover;
    }

    /** A sessão em que o bloqueio suave vale. Ela foi pedida pela pessoa, então não depende do horário. */
    private static JSONObject softPhase(JSONObject sync, long now) {
        JSONObject focus = sync.optJSONObject("focus");
        JSONObject soft = sync.optJSONObject("softBlock");
        if (focus == null || soft == null || focus.optLong("endsAt") <= now) return null;
        return soft.optBoolean("break".equals(focus.optString("phase")) ? "breaks" : "focus") ? focus : null;
    }

    static JSONObject contractAt(JSONObject sync, long now, GuardianMemory memory) {
        JSONObject contract = sync.optJSONObject("contract");
        if (contract == null || now < contract.optLong("startsAt") || now >= contract.optLong("endsAt")) return null;
        return memory.contractReleased(contract.optString("id")) ? null : contract;
    }

    private static String escalation(JSONObject sync, String category, long now, int tz, GuardianMemory memory) {
        JSONObject escalation = sync.optJSONObject("escalation");
        if (escalation == null || !escalation.optBoolean("enabled")) return null;
        if (memory.escalationReleased(sync, now, tz) || !mayIntervene(sync, now)) return null;
        int hits = memory.hits(sync, category, now, tz);
        if (hits == 0) return ESCALATION_WARN;
        return hits == 1 ? ESCALATION_SOFT : ESCALATION_HARD;
    }

    /** `null`: a trava não diz nada. Sem `key`: um passe abriu a fonte. */
    private static Cover locked(JSONObject sync, String packageName, String category, long now, GuardianMemory memory) {
        JSONObject lock = sync.optJSONObject("lock");
        if (lock == null) return null;
        JSONObject window = windowAt(lock.optJSONArray("windows"), now);
        if (window == null || memory.lockReleased(window.optLong("startsAt"), window.optLong("endsAt"))) return null;
        JSONObject source = sourceOf(lock.optJSONArray("sources"), packageName);
        if (source == null) return null;

        String heldBy = null;
        JSONObject focus = sync.optJSONObject("focus");
        if (contractAt(sync, now, memory) != null) heldBy = CONTRACT;
        else if (focus != null && focus.optLong("endsAt") > now && !"break".equals(focus.optString("phase"))) heldBy = "focus";

        Cover cover = new Cover();
        cover.heldBy = heldBy;
        JSONArray passes = lock.optJSONArray("passes");
        for (int i = 0; passes != null && i < passes.length(); i++) {
            JSONObject pass = passes.optJSONObject(i);
            if (pass == null || !listed(pass.optJSONArray("sources"), packageName)) continue;
            boolean started = !pass.isNull("runningUntil");
            if (started && now >= pass.optLong("runningUntil")) continue;
            if (started && heldBy == null) return new Cover();
            if (pass.optLong("remainingMs") <= 0) continue;
            try {
                cover.passes.put(
                    new JSONObject()
                        .put("id", pass.optString("id"))
                        .put("name", pass.optString("name"))
                        .put("minutes", (pass.optLong("remainingMs") + 59_999) / 60_000)
                );
            } catch (JSONException impossible) {
                throw new IllegalStateException(impossible);
            }
        }
        cover.category = category;
        cover.phase = LOCK;
        cover.key = LOCK;
        cover.hard = true;
        cover.passUntil = window.optLong("endsAt");
        cover.message = reminder(sync, category, LOCK, focus != null && focus.optLong("endsAt") > now ? focus : null);
        if (lock.optBoolean("freeAvailable")) cover.freeRewardId = text(source, "rewardId", null);
        return cover;
    }

    private static JSONObject windowAt(JSONArray windows, long now) {
        for (int i = 0; windows != null && i < windows.length(); i++) {
            JSONObject window = windows.optJSONObject(i);
            if (window != null && now >= window.optLong("startsAt") && now < window.optLong("endsAt")) return window;
        }
        return null;
    }

    private static Cover phase(
        JSONObject sync,
        String category,
        String phase,
        JSONObject session,
        long endsAt,
        String packageName
    ) {
        Cover cover = new Cover();
        cover.category = category;
        cover.phase = phase;
        cover.key = "phase:" + (category == null ? packageName : category) + ":" + endsAt;
        cover.passUntil = endsAt;
        cover.message = reminder(sync, category, phase, session);
        return cover;
    }

    /** A frase da tela: a da regra da pessoa, a tarefa em foco ou, na pausa, um descanso sem tela. */
    private static String reminder(JSONObject sync, String category, String phase, JSONObject session) {
        boolean pause = session != null && "break".equals(session.optString("phase"));
        // nem a regra nem a tarefa aparecem: a tela não pode sugerir o motivo da reserva
        if (phase.equals(PROTECTED)) return "Este horário está reservado";
        if (phase.equals("break")) return "Descansar a vista: levante, beba água, olhe para longe";
        JSONObject rule = category == null ? null : ruleFor(sync, category);
        if (rule != null) return messageOf(rule);
        String task = pause ? null : text(session, "taskName", null);
        if (task == null && phase.equals(LOCK)) task = text(sync.optJSONObject("lock"), "task", null);
        if (task != null) return task;
        if (phase.equals(CONTRACT)) return "Cumprir o contrato que você fez";
        if (phase.equals(LOCK)) return "Voltar ao que você planejou para hoje";
        if (phase.startsWith("escalation")) return "Voltar para o que você estava fazendo";
        return "Terminar a sessão de foco";
    }

    static String categoryOf(JSONObject sync, String packageName) {
        JSONArray categories = sync.optJSONArray("categories");
        for (int i = 0; categories != null && i < categories.length(); i++) {
            JSONObject category = categories.optJSONObject(i);
            if (category == null || !category.optBoolean("enabled")) continue;
            if (listed(category.optJSONArray("sources"), packageName)) return category.optString("id");
        }
        return null;
    }

    /** Fonte `app` com o nome do pacote, ou um site que tem app conhecido. */
    private static JSONObject sourceOf(JSONArray sources, String packageName) {
        for (int i = 0; sources != null && i < sources.length(); i++) {
            JSONObject source = sources.optJSONObject(i);
            if (source == null) continue;
            String pattern = source.optString("pattern");
            String type = source.optString("matchType");
            if ("app".equals(type) && pattern.equalsIgnoreCase(packageName)) return source;
            if ("domain".equals(type) && onDomain(pattern, packageName)) return source;
        }
        return null;
    }

    private static boolean listed(JSONArray sources, String packageName) {
        return sourceOf(sources, packageName) != null;
    }

    /** O app do serviço ou, no navegador (`site:`), o domínio e o que vem abaixo dele. */
    private static boolean onDomain(String domain, String front) {
        if (front.startsWith(SITE)) {
            String host = front.substring(SITE.length());
            return host.equals(domain) || host.endsWith("." + domain);
        }
        List<String> packages = APPS.get(domain);
        return packages != null && packages.contains(front);
    }

    /** O domínio do que está na barra do navegador; `null` para busca, página interna ou barra vazia. */
    static String hostOf(String bar) {
        if (bar == null) return null;
        String text = bar.trim().toLowerCase(Locale.ROOT).replaceFirst("^https?://", "");
        String host = text.split("[/?#:]", 2)[0].replaceFirst("^www\\.", "");
        return host.matches("([a-z0-9-]+\\.)+[a-z]{2,}") ? host : null;
    }

    /** A lista da Pausa Limpa é só de domínios. */
    private static boolean domainListed(JSONArray domains, String packageName) {
        for (int i = 0; domains != null && i < domains.length(); i++) {
            if (onDomain(domains.optString(i), packageName)) return true;
        }
        return false;
    }

    private static boolean contains(JSONArray values, String value) {
        for (int i = 0; value != null && values != null && i < values.length(); i++) {
            if (value.equals(values.optString(i))) return true;
        }
        return false;
    }

    /** A regra escrita para a categoria vence a que serve para qualquer uma. */
    private static JSONObject ruleFor(JSONObject sync, String category) {
        JSONArray rules = sync.optJSONArray("rules");
        JSONObject general = null;
        for (int i = 0; category != null && rules != null && i < rules.length(); i++) {
            JSONObject rule = rules.optJSONObject(i);
            if (rule == null) continue;
            JSONObject action = rule.optJSONObject("action");
            JSONObject trigger = rule.optJSONObject("trigger");
            if (action == null || trigger == null || !"dopamine-source".equals(trigger.optString("type"))) continue;
            String shows = action.optString("type");
            if (!shows.equals("show-intention") && !shows.equals("soft-block")) continue;
            String own = text(trigger, "category", null);
            if (category.equals(own)) return rule;
            if (own == null && general == null) general = rule;
        }
        return general;
    }

    private static String messageOf(JSONObject rule) {
        return text(rule.optJSONObject("action"), "message", rule.optString("name"));
    }

    private static String text(JSONObject from, String key, String otherwise) {
        if (from == null || from.isNull(key)) return otherwise;
        String value = from.optString(key);
        return value.isEmpty() ? otherwise : value;
    }

    /** Até quando o Tempo Protegido cobre as distrações; 0 sem ele. */
    private static long protectedUntil(JSONObject sync, long now) {
        JSONObject window = sync.optJSONObject("protectedWindow");
        if (window == null || !window.optBoolean("active") || !window.optBoolean("silenceDistractions")) return 0;
        return window.isNull("untilMs") ? now + ESCALATION_PASS_MS : window.optLong("untilMs");
    }

    /** Fora do trabalho e da rotina, nada aparece. `activeWindows` nulo: a qualquer hora. */
    private static boolean mayIntervene(JSONObject sync, long now) {
        JSONArray windows = sync.optJSONArray("activeWindows");
        return windows == null || windowAt(windows, now) != null;
    }
}
