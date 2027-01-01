package br.secondbrain.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.widget.RemoteViews;

/** Desenha o aviso: fechado, o texto com o foguinho no canto; aberto, uma cena do app. */
final class NoticeView {

    /** A largura que sobra para o título ao lado do foguinho num celular comum. Numa coluna menor, ele encolhe. */
    private static final int TITLE_WIDTH_DP = 156;

    private NoticeView() {}

    static RemoteViews small(Context context, NoticeLook look, String title, String body) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.notice_small);
        views.setTextViewText(R.id.notice_title, title);
        views.setTextViewText(R.id.notice_body, body);
        views.setInt(R.id.notice_tile, "setColorFilter", look.subject.color);
        views.setInt(R.id.notice_tile, "setImageAlpha", 64);
        views.setImageViewResource(R.id.notice_pose, pose(look.pose));
        return views;
    }

    static RemoteViews big(Context context, NoticeLook look, String title, String body) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.notice_big);
        views.setImageViewBitmap(R.id.notice_title, title(context, title));
        views.setContentDescription(R.id.notice_title, title);
        views.setTextViewText(R.id.notice_body, body);
        views.setImageViewResource(
            R.id.notice_scene,
            look.calm() ? R.drawable.widget_bg_calm : R.drawable.widget_bg_call
        );
        views.setImageViewResource(R.id.notice_pose, pose(look.pose));
        return views;
    }

    private static int pose(NoticeLook.Pose pose) {
        switch (pose) {
            case PARTY:
                return R.drawable.notice_party;
            case READ:
                return R.drawable.notice_read;
            case SLEEP:
                return R.drawable.notice_sleep;
            case TEA:
                return R.drawable.notice_tea;
            case WORRIED:
                return R.drawable.notice_worried;
            case MARSHMALLOW:
                return R.drawable.notice_marshmallow;
            case STRETCH:
                return R.drawable.notice_stretch;
            default:
                return R.drawable.notice_wave;
        }
    }

    /** Até duas linhas na fonte dos títulos do app, desenhadas em imagem. */
    private static Bitmap title(Context context, String value) {
        float density = context.getResources().getDisplayMetrics().density;
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        paint.setTypeface(context.getResources().getFont(R.font.irish_grover));
        paint.setTextSize(22 * density);
        paint.setColor(0xFFFFD36B);
        paint.setShadowLayer(3 * density, 0, 2 * density, 0xFF1D0C03);
        int width = Math.round(TITLE_WIDTH_DP * density);
        StaticLayout lines = StaticLayout.Builder.obtain(value, 0, value.length(), paint, width)
            .setMaxLines(2)
            .setEllipsize(TextUtils.TruncateAt.END)
            .setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED)
            .setIncludePad(false)
            .build();
        int pad = Math.round(3 * density);
        Bitmap bitmap = Bitmap.createBitmap(width, lines.getHeight() + 2 * pad, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.translate(0, pad);
        lines.draw(canvas);
        return bitmap;
    }
}
