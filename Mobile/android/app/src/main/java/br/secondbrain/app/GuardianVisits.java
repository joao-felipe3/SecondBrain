package br.secondbrain.app;

import java.time.Instant;
import org.json.JSONException;
import org.json.JSONObject;

/** Transforma "o que está na frente agora", lido a cada segundo, em visitas com começo e duração, para as cotas. */
final class GuardianVisits {

    private static final long MIN_MS = 3_000;
    /** Sem olhar por mais que isto (tela apagada, serviço parado), a visita acabou. */
    private static final long GAP_MS = 10_000;
    /** Uma visita longa sai em partes, para a cota avisar enquanto ela acontece. */
    private static final long PART_MS = 5 * 60_000;

    private String category;
    private String app;
    private long startedAt;
    private long countedMs;
    private long seenAt;
    private boolean continuation;

    /** O sinal a enviar, ou `null`. `category` nulo: nada que conte está na frente. */
    JSONObject observe(long now, String category, String app, boolean shareDetails, int tz) {
        boolean same = category != null && category.equals(this.category) && now - seenAt <= GAP_MS && now >= seenAt;
        if (same) {
            countedMs += now - seenAt;
            seenAt = now;
            this.app = app;
            if (countedMs < PART_MS) return null;
            JSONObject part = part(shareDetails, tz);
            startedAt = now;
            countedMs = 0;
            continuation = true;
            return part;
        }
        JSONObject closed = close(shareDetails, tz);
        this.category = category;
        this.app = app;
        startedAt = seenAt = now;
        countedMs = 0;
        continuation = false;
        return closed;
    }

    JSONObject close(boolean shareDetails, int tz) {
        boolean counts = category != null && countedMs >= (continuation ? 1_000 : MIN_MS);
        JSONObject part = counts ? part(shareDetails, tz) : null;
        category = null;
        return part;
    }

    private JSONObject part(boolean shareDetails, int tz) {
        try {
            JSONObject signal = new JSONObject()
                .put("source", "os-guardian")
                .put("clientEventId", "phone-" + startedAt + "-" + category)
                .put("dopamineCategory", category)
                .put("durationSeconds", countedMs / 1000)
                .put("occurredAt", Instant.ofEpochMilli(startedAt).toString())
                .put("continuation", continuation)
                .put("tzOffsetMinutes", tz);
            if (shareDetails) signal.put("appOrSite", app);
            return signal;
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
