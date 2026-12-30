package br.secondbrain.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.Build;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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

    /** Do Android 12 em diante o launcher escolhe o desenho pelo tamanho que a pessoa deu ao widget. */
    private static RemoteViews views(Context context) {
        if (Build.VERSION.SDK_INT < 31) return views(context, false);
        Map<SizeF, RemoteViews> sizes = new HashMap<>();
        sizes.put(new SizeF(180, 100), views(context, false));
        sizes.put(new SizeF(180, 230), views(context, true));
        return new RemoteViews(sizes);
    }

    private static RemoteViews views(Context context, boolean big) {
        int layout = big ? R.layout.widget_notice_big : R.layout.widget_notice;
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        JSONObject notice = saved(context);
        long now = System.currentTimeMillis();
        long at = notice == null ? 0 : notice.optLong("at");
        boolean shown = NoticeWidgetRules.shown(at, now);
        JSONObject data = shown ? notice.optJSONObject("data") : null;

        String title = "Tudo em dia";
        String body = "O foguinho está cochilando.";
        NoticeWidgetRules.Mood mood = NoticeWidgetRules.Mood.NOTHING;
        if (shown && data != null) {
            JSONObject timer = data.optJSONObject("timer");
            mood = NoticeWidgetRules.mood(
                notice.optString("tag"),
                !data.optString("reminderKey").isEmpty(),
                timer == null ? "" : timer.optString("kind")
            );
            title = notice.optString("title");
            body = notice.optString("body");
            if (mood == NoticeWidgetRules.Mood.FOCUS_DONE) title = "Mandou bem!";
            if (mood == NoticeWidgetRules.Mood.BREAK_DONE) title = "Bora voltar?";
            if (mood == NoticeWidgetRules.Mood.REMINDER) {
                // o nome do lembrete desce para o texto, e o título só chama
                body = title + "\n" + body;
                title = "Psiu!";
            }
        }
        views.setImageViewBitmap(R.id.widget_title, text(context, title, big ? 40 : 26, 0xFFFFD36B, true));
        views.setContentDescription(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_body, body);

        boolean happy = mood == NoticeWidgetRules.Mood.FOCUS_DONE;
        boolean asleep = mood == NoticeWidgetRules.Mood.NOTHING;
        int scene = big ? R.drawable.widget_bg_call_big : R.drawable.widget_bg_call;
        if (happy) scene = big ? R.drawable.widget_bg_pause_big : R.drawable.widget_bg_pause;
        if (asleep) scene = big ? R.drawable.widget_bg_calm_big : R.drawable.widget_bg_calm;
        views.setImageViewResource(R.id.widget_scene, scene);
        views.setViewVisibility(R.id.widget_happy, happy ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_sleep, asleep ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_call, happy || asleep ? View.GONE : View.VISIBLE);

        Intent app = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(
            R.id.widget_text,
            PendingIntent.getActivity(context, 0, app, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
        );

        int used = 0;
        if (data != null) {
            for (Notices.Button button : Notices.buttons(context, notice.optString("tag"), data)) {
                if (used == BUTTONS.length) break;
                if (!NoticeWidgetRules.useful(button.action, at, now)) continue;
                int color = used == 0 ? 0xFF3A1C02 : 0xFFFFE3A6;
                views.setImageViewBitmap(BUTTONS[used], text(context, button.title, big ? 20 : 17, color, false));
                views.setContentDescription(BUTTONS[used], button.title);
                views.setOnClickPendingIntent(BUTTONS[used], button.tap);
                views.setViewVisibility(BUTTONS[used], View.VISIBLE);
                used++;
            }
        }
        for (int i = used; i < BUTTONS.length; i++) views.setViewVisibility(BUTTONS[i], View.GONE);
        return views;
    }

    /** Uma linha na fonte dos títulos do app, desenhada em imagem. */
    private static Bitmap text(Context context, String value, int sizeDp, int color, boolean shadow) {
        float density = context.getResources().getDisplayMetrics().density;
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setTypeface(context.getResources().getFont(R.font.irish_grover));
        paint.setTextSize(sizeDp * density);
        paint.setColor(color);
        if (shadow) paint.setShadowLayer(3 * density, 0, 2 * density, 0xFF1D0C03);
        Paint.FontMetrics metrics = paint.getFontMetrics();
        int pad = Math.round(3 * density);
        // um aviso com título enorme não vira uma imagem enorme
        String line = value.length() > 40 ? value.substring(0, 39) + "…" : value;
        Bitmap bitmap = Bitmap.createBitmap(
            Math.max(1, (int) Math.ceil(paint.measureText(line)) + 2 * pad),
            (int) Math.ceil(metrics.descent - metrics.ascent) + pad,
            Bitmap.Config.ARGB_8888
        );
        new Canvas(bitmap).drawText(line, pad, -metrics.ascent, paint);
        return bitmap;
    }
}
