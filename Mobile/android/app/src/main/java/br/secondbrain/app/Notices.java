package br.secondbrain.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Monta o aviso e os botões dele, os mesmos que o `sw.js` põe no navegador. */
final class Notices {

    private static final String CHANNEL = "avisos";

    private Notices() {}

    /** `data` é o que veio com o aviso, ou nulo. */
    static NotificationCompat.Builder builder(
        Context context,
        String tag,
        String title,
        String body,
        String url,
        JSONObject data
    ) {
        JSONObject about = data == null ? new JSONObject() : data;
        JSONObject timer = about.optJSONObject("timer");
        boolean plain = about.optBoolean("plain");
        NoticeLook look = NoticeLook.of(tag, timer == null ? "" : timer.optString("kind"), plain);
        // no lembrete, o que importa é o nome da tarefa, que vem no texto
        boolean named = !plain && !about.optString("reminderKey").isEmpty() && !body.isEmpty();
        String heading = named ? body : title;
        String detail = named ? title : body;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Avisos", NotificationManager.IMPORTANCE_HIGH);
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        return new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice)
            .setColor(look.subject.color)
            .setSubText(look.subject.label.isEmpty() ? null : look.subject.label)
            // a pulseira e o leitor de tela leem daqui
            .setContentTitle(heading)
            .setContentText(detail)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(NoticeView.small(context, look, heading, detail))
            .setCustomBigContentView(NoticeView.big(context, look, heading, detail))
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

    /** Um botão do aviso, o mesmo na notificação e no widget. */
    static final class Button {

        final String action;
        final String title;
        final PendingIntent tap;

        Button(String action, String title, PendingIntent tap) {
            this.action = action;
            this.title = title;
            this.tap = tap;
        }
    }

    static void addButtons(Context context, NotificationCompat.Builder builder, String tag, JSONObject data) {
        for (Button button : buttons(context, tag, data)) builder.addAction(0, button.title, button.tap);
    }

    static List<Button> buttons(Context context, String tag, JSONObject data) {
        List<Button> result = new ArrayList<>();
        if (data == null) return result;
        String url = data.optString("url", "/");
        // a notificação só leva três botões; o widget mostra a escala inteira (`ratings`)
        String effort = data.optString("rpeKey");
        if (!effort.isEmpty()) {
            result.add(rating(context, tag, "Leve", effort, 3, url));
            result.add(rating(context, tag, "Médio", effort, 6, url));
            result.add(rating(context, tag, "Pesado", effort, 9, url));
            return result;
        }
        String reminder = data.optString("reminderKey");
        if (!reminder.isEmpty()) {
            result.add(answer(context, tag, "Concluir", "/api/reminders/actions", reminder, "done", url));
            result.add(answer(context, tag, "Adiar 1 h", "/api/reminders/actions", reminder, "snooze", url));
            return result;
        }
        JSONArray buttons = data.optJSONArray("buttons");
        for (int i = 0; buttons != null && i < buttons.length(); i++) {
            JSONObject button = buttons.optJSONObject(i);
            if (button == null) continue;
            String action = button.optString("action");
            String title = button.optString("title");
            // mexem no relógio do foco, que vive no app
            if (action.equals("pause") || action.equals("more10")) {
                result.add(new Button(action, title, open(context, tag, action, clockPath(data, action))));
            } else if (!data.optString("actionKey").isEmpty()) {
                String key = data.optString("actionKey");
                result.add(answer(context, tag, title, "/api/notice-actions", key, action, url));
            }
        }
        return result;
    }

    /** De 1 a 5 no widget; o servidor conta de 1 a 10. Vazio quando o aviso não pede a nota. */
    static List<Button> ratings(Context context, String tag, JSONObject data) {
        List<Button> result = new ArrayList<>();
        String effort = data == null ? "" : data.optString("rpeKey");
        for (int i = 1; !effort.isEmpty() && i <= 5; i++) {
            result.add(rating(context, tag, String.valueOf(i), effort, i * 2, data.optString("url", "/")));
        }
        return result;
    }

    private static Button rating(Context context, String tag, String title, String key, int rpe, String url) {
        return answer(context, tag, title, "/api/reminders/effort", key, "rpe-" + rpe, url);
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
    private static Button answer(
        Context context,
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
        return new Button(action, title, pending);
    }
}
