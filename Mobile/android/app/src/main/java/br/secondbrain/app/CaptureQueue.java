package br.secondbrain.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O que foi compartilhado ou ditado e ainda não chegou ao servidor. Fica no aparelho, fora do backup do Android. */
final class CaptureQueue {

    private static final String KEY = "waiting";

    private CaptureQueue() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("capture", Context.MODE_PRIVATE);
    }

    /** O corpo do pedido já pronto. O `clientId` não deixa o mesmo texto entrar duas vezes se a resposta se perder. */
    static synchronized void add(Context context, String text, String at) {
        try {
            JSONObject item = new JSONObject()
                .put("text", text)
                .put("source", "manual")
                .put("clientId", UUID.randomUUID().toString())
                .put("capturedAt", at);
            save(context, read(context).put(item));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    static synchronized List<JSONObject> waiting(Context context) {
        JSONArray saved = read(context);
        List<JSONObject> items = new ArrayList<>();
        for (int i = 0; i < saved.length(); i++) {
            if (saved.optJSONObject(i) != null) items.add(saved.optJSONObject(i));
        }
        return items;
    }

    static synchronized void remove(Context context, String clientId) {
        JSONArray left = new JSONArray();
        for (JSONObject item : waiting(context)) {
            if (!clientId.equals(item.optString("clientId"))) left.put(item);
        }
        save(context, left);
    }

    private static JSONArray read(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY, "[]"));
        } catch (JSONException broken) {
            return new JSONArray();
        }
    }

    /** `commit`: o texto precisa estar no disco antes de a tela dizer que guardou. */
    private static void save(Context context, JSONArray items) {
        prefs(context).edit().putString(KEY, items.toString()).commit();
    }
}
