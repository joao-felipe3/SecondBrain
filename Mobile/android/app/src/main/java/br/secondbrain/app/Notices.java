package br.secondbrain.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/** Monta o aviso e os botões dele, os mesmos que o `sw.js` põe no navegador. */
final class Notices {

    private static final String CHANNEL = "avisos";

    private Notices() {}

    static NotificationCompat.Builder builder(Context context, String tag, String title, String body, String url) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Avisos", NotificationManager.IMPORTANCE_HIGH);
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        return new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open(context, tag, "", url))
            .setAutoCancel(true);
    }

    /** `false` quando a pessoa tirou a permissão. */
    static boolean post(Context context, String tag, NotificationCompat.Builder builder) {
        try {
            NotificationManagerCompat.from(context).notify(tag, 0, builder.build());
            return true;
        } catch (SecurityException withoutPermission) {
            return false;
        }
    }

    static void addButtons(Context context, NotificationCompat.Builder builder, String tag, JSONObject data) {
        String url = data.optString("url", "/");
        String reminder = data.optString("reminderKey");
        if (!reminder.isEmpty()) {
            answer(context, builder, tag, "Concluir", "/api/reminders/actions", reminder, "done", url);
            answer(context, builder, tag, "Adiar 1 h", "/api/reminders/actions", reminder, "snooze", url);
            return;
        }
        JSONArray buttons = data.optJSONArray("buttons");
        for (int i = 0; buttons != null && i < buttons.length(); i++) {
            JSONObject button = buttons.optJSONObject(i);
            if (button == null) continue;
            String action = button.optString("action");
            String title = button.optString("title");
            // mexem no relógio do foco, que vive no app
            if (action.equals("pause") || action.equals("more10")) {
                builder.addAction(0, title, open(context, tag, action, clockPath(data, action)));
            } else if (!data.optString("actionKey").isEmpty()) {
                String key = data.optString("actionKey");
                answer(context, builder, tag, title, "/api/notice-actions", key, action, url);
            }
        }
    }

    private static String clockPath(JSONObject data, String action) {
        JSONObject timer = data.optJSONObject("timer");
        String task = timer == null || timer.isNull("taskId") ? "" : timer.optString("taskId");
        return "/?notice=" + action + "&at=" + data.optLong("at") + "&task=" + Uri.encode(task);
    }

    /** Abre o app. `url` nulo só o traz para a frente. */
    private static PendingIntent open(Context context, String tag, String action, String url) {
        Intent intent = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
            // sem isto, o Android trataria os botões de um mesmo aviso como um só
            .setData(Uri.fromParts("notice", tag, action));
        if (url != null) intent.putExtra("url", url);
        // o toque num botão não fecha o aviso sozinho
        if (!action.isEmpty()) intent.putExtra("tag", tag);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Um botão que responde direto ao servidor, sem abrir o app. */
    private static void answer(
        Context context,
        NotificationCompat.Builder builder,
        String tag,
        String title,
        String path,
        String key,
        String action,
        String url
    ) {
        Intent intent = new Intent(context, NoticeActionReceiver.class)
            .setData(Uri.fromParts("notice", tag, action))
            .putExtra("tag", tag)
            .putExtra("path", path)
            .putExtra("key", key)
            .putExtra("action", action)
            .putExtra("url", url);
        PendingIntent pending = PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        builder.addAction(0, title, pending);
    }
}
