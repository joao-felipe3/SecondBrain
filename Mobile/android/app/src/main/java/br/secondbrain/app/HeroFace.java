package br.secondbrain.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.view.View;

/** O herói dentro da tela da intenção, decepcionado ou com raiva. */
final class HeroFace extends View {

    private final HeroClip clip;
    private final Bitmap sheet;
    private final int scale;
    private final Paint art = new Paint();
    private final Rect from = new Rect();
    private final Rect to = new Rect();
    private int frame;

    private final Runnable step = new Runnable() {
        @Override
        public void run() {
            frame = clip.after(frame);
            invalidate();
            postDelayed(this, clip.frameMs);
        }
    };

    HeroFace(Context context, HeroClip clip) {
        super(context);
        this.clip = clip;
        this.sheet = clip.load(context);
        // cada ponto da arte ocupa um número inteiro de pixels da tela, senão ela borra
        this.scale = Math.max(1, Math.round(getResources().getDisplayMetrics().density * 1.4f));
        art.setFilterBitmap(false);
        // a mensagem já diz tudo: o leitor de tela passa por ele
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        setMeasuredDimension(HeroClip.CELL_W * scale, HeroClip.CELL_H * scale);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        postDelayed(step, clip.frameMs);
    }

    @Override
    protected void onDetachedFromWindow() {
        removeCallbacks(step);
        super.onDetachedFromWindow();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        int left = frame * HeroClip.CELL_W;
        from.set(left, 0, left + HeroClip.CELL_W, HeroClip.CELL_H);
        to.set(0, 0, getWidth(), getHeight());
        canvas.drawBitmap(sheet, from, to, art);
    }
}
