package br.secondbrain.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

/** As animações do herói: cada folha `hero_*` tem os quadros lado a lado. */
enum HeroClip {
    OPEN(R.drawable.hero_open, 5, 8, 4, 4),
    READ(R.drawable.hero_read, 16, 6, 0, 15),
    // a comemoração para no último quadro até o herói sair
    CHEER(R.drawable.hero_cheer, 16, 8, 15, 15),
    // ajoelha e fica ajoelhado
    SAD(R.drawable.hero_sad, 16, 8, 5, 12),
    // grita uma vez e depois só encara
    ANGRY(R.drawable.hero_angry, 16, 8, 7, 10);

    /** O tamanho de um quadro. */
    static final int CELL_W = 106;
    static final int CELL_H = 89;

    final int sheet;
    final int frames;
    final long frameMs;
    private final int loopFrom;
    private final int loopTo;

    HeroClip(int sheet, int frames, int fps, int loopFrom, int loopTo) {
        this.sheet = sheet;
        this.frames = frames;
        this.frameMs = 1_000 / fps;
        this.loopFrom = loopFrom;
        this.loopTo = loopTo;
    }

    int after(int frame) {
        return frame >= loopTo ? loopFrom : frame + 1;
    }

    Bitmap load(Context context) {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inScaled = false;
        return BitmapFactory.decodeResource(context.getResources(), sheet, options);
    }
}
