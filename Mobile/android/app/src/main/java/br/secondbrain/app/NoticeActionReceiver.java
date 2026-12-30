package br.secondbrain.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Um botão do aviso respondido com o app fechado. A chave do aviso vale uma vez e dispensa a sessão. */
public class NoticeActionReceiver extends BroadcastReceiver {

    /** O Android dá uns 10 segundos para isto terminar. */
    private static final int TIMEOUT_MS = 4000;

    @Override
    public void onReceive(Context context, Intent intent) {
        String tag = intent.getStringExtra("tag");
        NotificationManagerCompat.from(context).cancel(tag, 0);
        NoticeWidget.forget(context, tag);
        NoticeWidget.used(context);
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                int status = send(context, intent);
                if (status < 200 || status >= 300) warn(context, status, intent.getStringExtra("url"));
            } finally {
                pending.finish();
            }
        }).start();
    }

    /** O código da resposta, ou 0 quando o servidor não respondeu. */
    private static int send(Context context, Intent intent) {
        String host = ServerAddressPlugin.savedHost(context);
        if (host == null) return 0;
        HttpsURLConnection connection = null;
        try {
            JSONObject body = new JSONObject()
                .put("key", intent.getStringExtra("key"))
                .put("action", intent.getStringExtra("action"));
            connection = (HttpsURLConnection) new URL("https://" + host + intent.getStringExtra("path")).openConnection();
            connection.setRequestMethod("POST");
            connection.setRequestProperty("content-type", "application/json");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            return connection.getResponseCode();
        } catch (Exception unreachable) {
            return 0;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static void warn(Context context, int status, String url) {
        String title = "Não deu para responder daqui";
        if (status == 409) title = "Ainda faltam passos do checklist";
        if (status == 410) title = "Este aviso já foi respondido";
        String tag = "reminder-problem";
        Notices.post(context, tag, Notices.builder(context, tag, title, "Toque para abrir o app.", url));
    }
}
