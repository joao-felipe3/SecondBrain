package br.secondbrain.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

/** Um botão do aviso respondido com o app fechado. A chave do aviso vale uma vez e dispensa a sessão. */
public class NoticeActionReceiver extends BroadcastReceiver {

    /** O Android dá uns 10 segundos para isto terminar. */
    private static final int TIMEOUT_MS = 4000;

    @Override
    public void onReceive(Context context, Intent intent) {
        String tag = intent.getStringExtra("tag");
        // guardados para voltar caso a resposta não chegue ao servidor
        Notification shown = posted(context, tag);
        String onWidget = NoticeWidget.snapshot(context, tag);
        NotificationManagerCompat.from(context).cancel(tag, 0);
        NoticeWidget.forget(context, tag);
        NoticeWidget.used(context);
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                Answer answer = send(context, intent);
                String url = intent.getStringExtra("url");
                if (NoticeWidgetRules.retryable(answer.status)) {
                    NoticeWidget.restore(context, onWidget);
                    if (shown != null) repost(context, tag, shown);
                }
                if (answer.status < 200 || answer.status >= 300) warn(context, answer.status, url);
                else if (!answer.effortKey.isEmpty()) askEffort(context, answer.effortKey, url);
            } finally {
                pending.finish();
            }
        }).start();
    }

    /** O código da resposta (0 quando o servidor não respondeu) e a chave da nota de esforço, se ele a pediu. */
    private static final class Answer {

        final int status;
        final String effortKey;

        Answer(int status, String effortKey) {
            this.status = status;
            this.effortKey = effortKey;
        }
    }

    private static Answer send(Context context, Intent intent) {
        String host = ServerAddressPlugin.savedHost(context);
        if (host == null) return new Answer(0, "");
        HttpsURLConnection connection = null;
        try {
            String action = intent.getStringExtra("action");
            JSONObject body = new JSONObject().put("key", intent.getStringExtra("key"));
            if (action.startsWith("rpe-")) body.put("rpe", Integer.parseInt(action.substring(4)));
            else body.put("action", action);
            connection = (HttpsURLConnection) new URL("https://" + host + intent.getStringExtra("path")).openConnection();
            connection.setRequestMethod("POST");
            connection.setRequestProperty("content-type", "application/json");
            // só o app sabe mostrar a pergunta; um servidor antigo ignora o cabeçalho
            if ("done".equals(action)) connection.setRequestProperty("x-ask-effort", "1");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            int status = connection.getResponseCode();
            return new Answer(status, status == 200 && "done".equals(action) ? effortKey(connection) : "");
        } catch (Exception unreachable) {
            return new Answer(0, "");
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static Notification posted(Context context, String tag) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        for (StatusBarNotification active : manager.getActiveNotifications()) {
            if (tag != null && tag.equals(active.getTag())) return active.getNotification();
        }
        return null;
    }

    private static void repost(Context context, String tag, Notification notification) {
        try {
            NotificationManagerCompat.from(context).notify(tag, 0, notification);
        } catch (SecurityException withoutPermission) {
            // sem permissão não há o que devolver
        }
    }

    private static String effortKey(HttpsURLConnection connection) {
        try (InputStream in = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[256];
            for (int read = in.read(chunk); read > 0 && bytes.size() < 4096; read = in.read(chunk)) {
                bytes.write(chunk, 0, read);
            }
            return new JSONObject(bytes.toString("UTF-8")).optString("rpeKey");
        } catch (Exception unreadable) {
            return "";
        }
    }

    /** Sem o nome da tarefa: este aviso nasce no aparelho e não sabe do modo privado. Não toca de novo. */
    private static void askEffort(Context context, String key, String url) {
        String tag = "effort";
        String title = "O quanto isso drenou sua barra?";
        String body = "Missão concluída. Sua nota ajusta a previsão de energia.";
        try {
            JSONObject data = new JSONObject().put("rpeKey", key).put("url", url);
            NotificationCompat.Builder builder = Notices.builder(context, tag, title, body, url, data).setSilent(true);
            Notices.addButtons(context, builder, tag, data);
            NoticeWidget.show(context, tag, title, body, data);
            Notices.post(context, tag, builder);
        } catch (JSONException impossible) {
            // as duas chaves são textos fixos
        }
    }

    private static void warn(Context context, int status, String url) {
        String title = "Não deu para responder daqui";
        if (status == 409) title = "Ainda faltam passos do checklist";
        if (status == 410) title = "Este aviso já foi respondido";
        String body = NoticeWidgetRules.retryable(status)
            ? "Sem contato com o servidor. Confira a internet e a VPN e toque de novo no botão."
            : "Toque para abrir o app.";
        String tag = "reminder-problem";
        Notices.post(context, tag, Notices.builder(context, tag, title, body, url, null));
    }
}
