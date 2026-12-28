package br.secondbrain.app;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Quando mostrar a tela da intenção no celular (ADR-045). Lê a mesma resposta de sincronização que o Guardião do
 * computador e não depende do Android, para ser testada sozinha.
 */
final class GuardianRules {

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

    /** A tela a mostrar. `ruleId` nulo: é o bloqueio suave de uma sessão do cronômetro. */
    static final class Cover {

        final String category;
        final String message;
        final String phase;
        final String ruleId;
        /** Onde a escolha fica guardada. */
        final String key;
        /** Até quando "deixar passar" e "voltar" calam a tela. */
        final long passUntil;

        private Cover(String category, String message, String phase, String ruleId, String key, long passUntil) {
            this.category = category;
            this.message = message;
            this.phase = phase;
            this.ruleId = ruleId;
            this.key = key;
            this.passUntil = passUntil;
        }
    }

    private GuardianRules() {}

    static Cover cover(JSONObject sync, String packageName, long now, Map<String, Long> quiet) {
        if (sync == null || packageName == null || !sync.optBoolean("active")) return null;
        if (listed(sync.optJSONArray("ignored"), packageName) || listed(sync.optJSONArray("fixedAllowlist"), packageName)) {
            return null;
        }
        String category = categoryOf(sync, packageName);
        if (category == null) return null;
        JSONObject rule = ruleFor(sync, category);
        String message = rule == null ? null : messageOf(rule);

        JSONObject focus = sync.optJSONObject("focus");
        JSONObject soft = sync.optJSONObject("softBlock");
        if (focus != null && focus.optLong("endsAt") > now) {
            boolean pause = "break".equals(focus.optString("phase"));
            // a sessão foi pedida pela pessoa, então não depende do horário
            if (soft != null && soft.optBoolean(pause ? "breaks" : "focus")) {
                if (pause) message = "Descansar a vista: levante, beba água, olhe para longe";
                else if (message == null) message = text(focus, "taskName", "Terminar a sessão de foco");
                String key = "phase:" + category + ":" + focus.optLong("endsAt");
                if (quiet.getOrDefault(key, 0L) > now) return null;
                return new Cover(category, message, pause ? "break" : "focus", null, key, focus.optLong("endsAt"));
            }
        }

        if (rule == null || !mayIntervene(sync, now)) return null;
        String id = rule.optString("id");
        if (quiet.getOrDefault(id, 0L) > now) return null;
        long wait = (long) (Math.max(0, rule.optDouble("cooldownMinutes", 0)) * 60_000);
        return new Cover(category, message, null, id, id, now + wait);
    }

    private static String categoryOf(JSONObject sync, String packageName) {
        JSONArray categories = sync.optJSONArray("categories");
        for (int i = 0; categories != null && i < categories.length(); i++) {
            JSONObject category = categories.optJSONObject(i);
            if (category == null || !category.optBoolean("enabled")) continue;
            if (listed(category.optJSONArray("sources"), packageName)) return category.optString("id");
        }
        return null;
    }

    /** Fonte `app` com o nome do pacote, ou um site que tem app conhecido. */
    private static boolean listed(JSONArray sources, String packageName) {
        for (int i = 0; sources != null && i < sources.length(); i++) {
            JSONObject source = sources.optJSONObject(i);
            if (source == null) continue;
            String pattern = source.optString("pattern");
            String type = source.optString("matchType");
            if ("app".equals(type) && pattern.equalsIgnoreCase(packageName)) return true;
            if ("domain".equals(type)) {
                List<String> packages = APPS.get(pattern);
                if (packages != null && packages.contains(packageName)) return true;
            }
        }
        return false;
    }

    /** A regra escrita para a categoria vence a que serve para qualquer uma. */
    private static JSONObject ruleFor(JSONObject sync, String category) {
        JSONArray rules = sync.optJSONArray("rules");
        JSONObject general = null;
        for (int i = 0; rules != null && i < rules.length(); i++) {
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

    /** Fora do trabalho e da rotina, nada aparece. `activeWindows` nulo: a qualquer hora. */
    private static boolean mayIntervene(JSONObject sync, long now) {
        JSONArray windows = sync.optJSONArray("activeWindows");
        if (windows == null) return true;
        for (int i = 0; i < windows.length(); i++) {
            JSONObject window = windows.optJSONObject(i);
            if (window != null && now >= window.optLong("startsAt") && now < window.optLong("endsAt")) return true;
        }
        return false;
    }
}
