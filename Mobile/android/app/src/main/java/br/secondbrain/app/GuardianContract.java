package br.secondbrain.app;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Quebras de um contrato de foco no celular (Fase 13, item 17). Como no computador, só percebe e registra: desligar o
 * Guardião, tirar uma permissão, pausar ou mexer no relógio continua sempre possível.
 */
final class GuardianContract {

    /** Parado ou pausado por menos que isto não é quebra: pode ter sido um toque errado. */
    static final long TOLERANCE_MS = 60_000;
    /** Um acerto automático do relógio é bem menor que isto. */
    private static final long CLOCK_JUMP_MS = 120_000;
    private static final long SAVE_EVERY_MS = 15_000;

    private JSONObject data;
    private long lastNow;
    private long lastElapsed = -1;
    private JSONObject lastContract;
    private long pausedSince = -1;
    private boolean sawSites;
    private boolean changed;

    GuardianContract(String saved) {
        try {
            data = saved == null ? new JSONObject() : new JSONObject(saved);
        } catch (JSONException broken) {
            data = new JSONObject();
        }
    }

    String save() {
        changed = false;
        return data.toString();
    }

    boolean changed() {
        return changed;
    }

    /**
     * A cada segundo, com o Guardião de pé.
     *
     * @param contract o contrato que vale agora, ou `null`
     * @param elapsed o tempo desde que o celular ligou, contando o sono
     */
    List<JSONObject> look(JSONObject contract, boolean active, boolean sites, long now, long elapsed, int boot) {
        List<JSONObject> events = new ArrayList<>();
        boolean jumped = lastElapsed >= 0 && Math.abs(now - (lastNow + elapsed - lastElapsed)) > CLOCK_JUMP_MS;
        // vale a hora em que o contrato ainda corria, mesmo que o relógio tenha ido para depois do fim
        if (jumped && lastContract != null) add(events, lastContract, "clock-changed", "-" + lastNow, lastNow);
        lastNow = now;
        lastElapsed = elapsed;
        lastContract = contract;

        if (contract == null) {
            pausedSince = -1;
            sawSites = false;
            if (data.has("watch")) {
                data.remove("watch");
                changed = true;
            }
            return events;
        }
        if (active) pausedSince = -1;
        else if (pausedSince < 0) pausedSince = now;
        else if (now - pausedSince >= TOLERANCE_MS) add(events, contract, "paused", "", pausedSince);

        if (sites) sawSites = true;
        else if (sawSites) add(events, contract, "extension-off", "-celular", now);

        JSONObject watch = data.optJSONObject("watch");
        boolean fresh = watch != null
            && watch.optString("id").equals(contract.optString("id"))
            && elapsed - watch.optLong("elapsed") < SAVE_EVERY_MS;
        if (!fresh) {
            try {
                data.put(
                    "watch",
                    new JSONObject()
                        .put("id", contract.optString("id"))
                        .put("endsAt", contract.optLong("endsAt"))
                        .put("now", now)
                        .put("elapsed", elapsed)
                        .put("boot", boot)
                );
            } catch (JSONException impossible) {
                throw new IllegalStateException(impossible);
            }
            changed = true;
        }
        return events;
    }

    /** Desde quando há uma vigia aberta, ou 0. */
    long watchedAt() {
        JSONObject watch = data.optJSONObject("watch");
        return watch == null ? 0 : watch.optLong("now");
    }

    /**
     * Na volta do Guardião: ficou parado durante o contrato por ação da pessoa? Reiniciar o celular não é quebra, nem
     * o Android encerrar o serviço por conta própria.
     */
    List<JSONObject> back(boolean byPerson, long now, long elapsed, int boot) {
        List<JSONObject> events = new ArrayList<>();
        JSONObject watch = data.optJSONObject("watch");
        if (watch == null) return events;
        data.remove("watch");
        changed = true;
        long since = watch.optLong("now");
        long inside = Math.min(now, watch.optLong("endsAt")) - since;
        long away = elapsed - watch.optLong("elapsed");
        if (byPerson && watch.optInt("boot") == boot && Math.min(away, inside) >= TOLERANCE_MS) {
            add(events, watch, "client-closed", "-" + since, since);
        }
        return events;
    }

    /** Desligado no app, ou sem uma das permissões, com o contrato valendo. */
    List<JSONObject> off(JSONObject contract, String how, long now) {
        List<JSONObject> events = new ArrayList<>();
        if (contract == null) return events;
        add(events, contract, "client-closed", "-" + how, now);
        // já registrado: a volta não registra outra
        if (data.has("watch")) {
            data.remove("watch");
            changed = true;
        }
        return events;
    }

    /** Uma vez por contrato: a quebra é o fato, não cada segundo dela. */
    private void add(List<JSONObject> events, JSONObject contract, String kind, String detail, long at) {
        String contractId = contract.optString("id");
        // o mesmo começo de id do computador: a pausa vista nos dois conta uma vez só
        String id = "contrato-" + contractId + "-" + kind + detail;
        JSONArray reported = data.optJSONArray("reported");
        if (reported == null) reported = new JSONArray();
        for (int i = 0; i < reported.length(); i++) {
            if (id.equals(reported.optString(i))) return;
        }
        reported.put(id);
        while (reported.length() > 50) reported.remove(0);
        try {
            data.put("reported", reported);
            events.add(
                new JSONObject()
                    .put("clientEventId", id)
                    .put("contractId", contractId)
                    .put("kind", kind)
                    .put("occurredAt", Instant.ofEpochMilli(at).toString())
            );
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
        changed = true;
    }
}
