package br.secondbrain.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;

/**
 * O herói que flutua sobre os outros apps durante o foco. Usa a permissão de aparecer sobre outros apps que o Guardião
 * já tem. Os métodos públicos podem ser chamados de qualquer thread.
 */
final class HeroOverlay {

    private static final int PILL_DP = 28;
    private static final int TARGET_DP = 120;

    private final Context context;
    private final SharedPreferences prefs;
    private final Runnable dismissed;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final WindowManager windows;
    private final float density;

    private HeroView view;
    private View target;
    private WindowManager.LayoutParams place;
    private HeroRules.Show mode = HeroRules.Show.HIDDEN;
    private long endsAt;
    private HeroClip clip = HeroClip.OPEN;
    private Bitmap sheet;
    private int frame;

    HeroOverlay(Context context, SharedPreferences prefs, Runnable dismissed) {
        this.context = context;
        this.prefs = prefs;
        this.dismissed = dismissed;
        this.windows = context.getSystemService(WindowManager.class);
        this.density = context.getResources().getDisplayMetrics().density;
    }

    void show(HeroRules.Show wanted, long focusEndsAt) {
        main.post(() -> {
            if (wanted == HeroRules.Show.HIDDEN) {
                remove();
                return;
            }
            endsAt = focusEndsAt;
            if (view == null && !add()) return;
            if (wanted != mode) {
                mode = wanted;
                play(wanted == HeroRules.Show.CHEER ? HeroClip.CHEER : HeroClip.OPEN);
            }
        });
    }

    void hide() {
        show(HeroRules.Show.HIDDEN, 0);
    }

    /** Cada ponto da arte ocupa um número inteiro de pixels da tela, senão ela borra. */
    private int scale() {
        return Math.max(1, Math.round(density));
    }

    private int dp(int value) {
        return Math.round(value * density);
    }

    private int width() {
        return HeroClip.CELL_W * scale();
    }

    private int height() {
        return HeroClip.CELL_H * scale() + dp(PILL_DP);
    }

    private static WindowManager.LayoutParams params(int width, int height, int flags) {
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
            width,
            height,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | flags,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.LEFT;
        return params;
    }

    private boolean add() {
        DisplayMetrics screen = context.getResources().getDisplayMetrics();
        place = params(width(), height(), 0);
        place.x = clamp(prefs.getInt("heroX", screen.widthPixels), screen.widthPixels - width());
        place.y = clamp(prefs.getInt("heroY", screen.heightPixels * 7 / 10), screen.heightPixels - height());
        HeroView added = new HeroView(context);
        try {
            windows.addView(added, place);
        } catch (RuntimeException refused) {
            // a permissão pode ter sido tirada agora
            Log.w("Guardiao", "o herói não apareceu: " + refused.getClass().getSimpleName());
            return false;
        }
        view = added;
        mode = HeroRules.Show.HIDDEN;
        return true;
    }

    private void remove() {
        main.removeCallbacks(step);
        removeTarget();
        if (view != null) windows.removeView(view);
        view = null;
        sheet = null;
        mode = HeroRules.Show.HIDDEN;
    }

    private static int clamp(int value, int max) {
        return Math.max(0, Math.min(value, max));
    }

    private void play(HeroClip next) {
        main.removeCallbacks(step);
        load(next);
        step.run();
    }

    private void load(HeroClip next) {
        clip = next;
        frame = 0;
        sheet = next.load(context);
    }

    private final Runnable step = new Runnable() {
        @Override
        public void run() {
            if (view == null) return;
            view.shown = frame;
            view.invalidate();
            if (clip == HeroClip.OPEN && frame == clip.frames - 1) load(HeroClip.READ);
            else frame = clip.after(frame);
            main.postDelayed(this, clip.frameMs);
        }
    };

    private void addTarget() {
        if (target != null) return;
        WindowManager.LayoutParams params = params(
            WindowManager.LayoutParams.MATCH_PARENT,
            dp(TARGET_DP),
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
        );
        params.gravity = Gravity.BOTTOM;
        target = new TargetView(context);
        windows.addView(target, params);
    }

    private void removeTarget() {
        if (target != null) windows.removeView(target);
        target = null;
    }

    private boolean overTarget() {
        DisplayMetrics screen = context.getResources().getDisplayMetrics();
        boolean middle = Math.abs(place.x + width() / 2 - screen.widthPixels / 2) < dp(70);
        return middle && place.y + height() > screen.heightPixels - dp(TARGET_DP);
    }

    private final class HeroView extends View {

        int shown;
        private final Paint art = new Paint();
        private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint pill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int slop;
        private float downX;
        private float downY;
        private int startX;
        private int startY;
        private boolean dragging;

        HeroView(Context context) {
            super(context);
            art.setFilterBitmap(false);
            text.setTextAlign(Paint.Align.CENTER);
            text.setTextSize(13 * getResources().getDisplayMetrics().scaledDensity);
            text.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            text.setColor(0xFFECE3D2);
            slop = ViewConfiguration.get(context).getScaledTouchSlop();
            setContentDescription("Seu herói, no foco");
        }

        @Override
        protected void onDraw(Canvas canvas) {
            if (sheet == null) return;
            int drawn = HeroClip.CELL_H * scale();
            canvas.save();
            // na metade direita da tela, ele se vira para dentro dela
            if (place.x + getWidth() / 2 > getResources().getDisplayMetrics().widthPixels / 2) {
                canvas.scale(-1, 1, getWidth() / 2f, 0);
            }
            int left = Math.min(shown, clip.frames - 1) * HeroClip.CELL_W;
            canvas.drawBitmap(sheet, new Rect(left, 0, left + HeroClip.CELL_W, HeroClip.CELL_H), new Rect(0, 0, getWidth(), drawn), art);
            canvas.restore();

            long seconds = Math.max(0, (endsAt - System.currentTimeMillis() + 999) / 1000);
            String label = mode == HeroRules.Show.CHEER
                ? "feito!"
                : String.format("%02d:%02d", seconds / 60, seconds % 60);
            float half = text.measureText(label) / 2 + dp(10);
            float middle = getWidth() / 2f;
            RectF box = new RectF(middle - half, drawn + dp(2), middle + half, drawn + dp(PILL_DP - 3));
            pill.setColor(0xE61C1815);
            canvas.drawRoundRect(box, box.height() / 2, box.height() / 2, pill);
            canvas.drawText(label, middle, box.centerY() - (text.ascent() + text.descent()) / 2, text);
        }

        @Override
        public boolean onTouchEvent(MotionEvent event) {
            switch (event.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    downX = event.getRawX();
                    downY = event.getRawY();
                    startX = place.x;
                    startY = place.y;
                    dragging = false;
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = event.getRawX() - downX;
                    float dy = event.getRawY() - downY;
                    if (!dragging && Math.hypot(dx, dy) < slop) return true;
                    dragging = true;
                    addTarget();
                    DisplayMetrics screen = getResources().getDisplayMetrics();
                    place.x = clamp(startX + Math.round(dx), screen.widthPixels - width());
                    place.y = clamp(startY + Math.round(dy), screen.heightPixels - height());
                    windows.updateViewLayout(this, place);
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (!dragging) return true;
                    dragging = false;
                    removeTarget();
                    if (event.getActionMasked() == MotionEvent.ACTION_UP && overTarget()) {
                        remove();
                        dismissed.run();
                    } else {
                        prefs.edit().putInt("heroX", place.x).putInt("heroY", place.y).apply();
                    }
                    return true;
                default:
                    return false;
            }
        }
    }

    /** O × de baixo, que aparece enquanto ele é arrastado. */
    private final class TargetView extends View {

        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        TargetView(Context context) {
            super(context);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float x = getWidth() / 2f;
            float y = getHeight() / 2f;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(0xE63C342E);
            canvas.drawCircle(x, y, dp(28), paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(dp(2));
            paint.setColor(0xFFECE3D2);
            canvas.drawCircle(x, y, dp(28), paint);
            canvas.drawLine(x - dp(8), y - dp(8), x + dp(8), y + dp(8), paint);
            canvas.drawLine(x - dp(8), y + dp(8), x + dp(8), y - dp(8), paint);
        }
    }
}
