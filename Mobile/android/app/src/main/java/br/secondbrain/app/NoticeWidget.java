package br.secondbrain.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget da tela inicial (Fase 17, item 31): o último aviso que pede resposta, com os mesmos botões da notificação. Não
 * pergunta nada ao servidor; só mostra o que chegou.
 */
public class NoticeWidget extends AppWidgetProvider {

    private static final String KEY = "widget";
    private static final int[] BUTTONS = { R.id.widget_first, R.id.widget_second, R.id.widget_third };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        manager.updateAppWidget(ids, views(context));
    }

    /** Um aviso novo chegou. Sem botões ele não toma o lugar de outro que ainda espera resposta. */
    static void show(Context context, String tag, String title, String body, JSONObject data) {
        if (Notices.buttons(context, tag, data).isEmpty()) {
            forget(context, tag);
            return;
        }
        try {
            JSONObject notice = new JSONObject()
                .put("tag", tag)
                .put("title", title)
                .put("body", body)
                .put("data", data)
                .put("at", System.currentTimeMillis());
            NoticesPlugin.prefs(context).edit().putString(KEY, notice.toString()).apply();
        } catch (JSONException broken) {
            return;
        }
        refresh(context);
    }

    /** O aviso foi respondido (ou trocado): sai do widget. */
    static void forget(Context context, String tag) {
        JSONObject notice = saved(context);
        if (notice == null || !notice.optString("tag").equals(tag)) return;
        NoticesPlugin.prefs(context).edit().remove(KEY).apply();
        refresh(context);
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, NoticeWidget.class));
        if (ids.length > 0) manager.updateAppWidget(ids, views(context));
    }

    private static JSONObject saved(Context context) {
        SharedPreferences prefs = NoticesPlugin.prefs(context);
        String text = prefs.getString(KEY, null);
        if (text == null) return null;
        try {
            return new JSONObject(text);
        } catch (JSONException broken) {
            return null;
        }
    }

    private static RemoteViews views(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_notice);
        JSONObject notice = saved(context);
        long now = System.currentTimeMillis();
        long at = notice == null ? 0 : notice.optLong("at");
        boolean shown = NoticeWidgetRules.shown(at, now);
        views.setTextViewText(R.id.widget_title, shown ? notice.optString("title") : "SecondBrain");
        views.setTextViewText(R.id.widget_body, shown ? notice.optString("body") : "Nada esperando resposta.");

        Intent app = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(
            R.id.widget_text,
            PendingIntent.getActivity(context, 0, app, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
        );

        int used = 0;
        if (shown) {
            JSONObject data = notice.optJSONObject("data");
            List<Notices.Button> buttons = Notices.buttons(context, notice.optString("tag"), data);
            for (Notices.Button button : buttons) {
                if (used == BUTTONS.length) break;
                if (!NoticeWidgetRules.useful(button.action, at, now)) continue;
                views.setTextViewText(BUTTONS[used], button.title);
                views.setOnClickPendingIntent(BUTTONS[used], button.tap);
                views.setViewVisibility(BUTTONS[used], View.VISIBLE);
                used++;
            }
        }
        for (int i = used; i < BUTTONS.length; i++) views.setViewVisibility(BUTTONS[i], View.GONE);
        return views;
    }
}
