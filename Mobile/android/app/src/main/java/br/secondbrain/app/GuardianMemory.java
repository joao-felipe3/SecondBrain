package br.secondbrain.app;

import java.time.Instant;
import java.util.Iterator;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * O que o celular precisa lembrar entre uma sincronização e outra: telas já respondidas, reincidências do dia e o
 * que a emergência abriu, que vale na hora, com ou sem rede.
 */
final class GuardianMemory {

    static final long SNOOZE_MS = 5 * 60_000;

    private JSONObject data;

    GuardianMemory(String saved) {
        try {
            data = saved == null ? new JSONObject() : new JSONObject(saved);
        } catch (JSONException broken) {
            data = new JSONObject();
        }
    }

    String save() {
        return data.toString();
    }

    /** O dia no fuso do celular. `tz` é o `getTimezoneOffset` do navegador. */
    static String day(long now, int tz) {
        return Instant.ofEpochMilli(now - tz * 60_000L).toString().substring(0, 10);
    }

    boolean quiet(String key, long now) {
        JSONObject quiet = data.optJSONObject("quiet");
        return quiet != null && quiet.optLong(key) > now;
    }

    private void hush(String key, long until, long now) throws JSONException {
        JSONObject kept = new JSONObject();
        JSONObject quiet = data.optJSONObject("quiet");
        for (Iterator<String> keys = quiet == null ? null : quiet.keys(); keys != null && keys.hasNext(); ) {
            String other = keys.next();
            if (quiet.optLong(other) > now) kept.put(other, quiet.optLong(other));
        }
        data.put("quiet", kept.put(key, until));
    }

    /** As reincidências de hoje: o maior entre o que o celular viu e o que o servidor contou. */
    int hits(JSONObject sync, String category, long now, int tz) {
        String today = day(now, tz);
        JSONObject local = today.equals(data.optString("day")) ? data.optJSONObject("hits") : null;
        JSONObject remote = sync.optJSONObject("escalation");
        JSONObject counted = remote != null && today.equals(remote.optString("day")) ? remote.optJSONObject("hits") : null;
        return Math.max(local == null ? 0 : local.optInt(category), counted == null ? 0 : counted.optInt(category));
    }

    boolean escalationReleased(JSONObject sync, long now, int tz) {
        String today = day(now, tz);
        JSONObject remote = sync.optJSONObject("escalation");
        boolean there = remote != null && today.equals(remote.optString("day")) && remote.optBoolean("releasedToday");
        return there || today.equals(data.optString("releasedDay"));
    }

    boolean contractReleased(String id) {
        return id.equals(data.optString("contract"));
    }

    /** A trava liberada pela emergência: a janela que continha aquele momento não vale mais. */
    boolean lockReleased(long startsAt, long endsAt) {
        long at = data.optLong("lockReleasedAt", -1);
        return at >= startsAt && at < endsAt;
    }

    void release(GuardianRules.Cover cover, long now, int tz) {
        try {
            if (cover.phase.equals(GuardianRules.CONTRACT)) data.put("contract", cover.contractId);
            if (cover.phase.equals(GuardianRules.LOCK)) data.put("lockReleasedAt", now);
            if (cover.phase.equals(GuardianRules.ESCALATION_HARD)) data.put("releasedDay", day(now, tz));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    /** O que a escolha na tela muda. No bloqueio duro, nada: a tela volta. */
    void answer(GuardianRules.Cover cover, String choice, JSONObject sync, long now, int tz) {
        if (cover.hard) return;
        boolean passed = choice.equals("pass") || choice.equals("snooze");
        try {
            if (choice.equals("snooze")) hush(cover.key, now + SNOOZE_MS, now);
            // "voltar" numa sessão não cala: quem voltar ao app vê a tela de novo
            else if (choice.equals("pass") || cover.ruleId != null) hush(cover.key, cover.passUntil, now);
            JSONObject escalation = sync == null ? null : sync.optJSONObject("escalation");
            if (passed && escalation != null && escalation.optBoolean("enabled") && cover.category != null) {
                String today = day(now, tz);
                int count = hits(sync, cover.category, now, tz) + 1;
                if (!today.equals(data.optString("day"))) data.put("day", today).put("hits", new JSONObject());
                data.getJSONObject("hits").put(cover.category, count);
            }
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
}
