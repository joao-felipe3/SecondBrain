package br.secondbrain.app;

/** Até quando o widget mostra um aviso, sem depender do Android, para ser testado sozinho. */
final class NoticeWidgetRules {

    private static final long MINUTE = 60_000;
    /** Um aviso de ontem não é mais o que há para fazer. */
    private static final long SHOWN_MS = 12 * 60 * MINUTE;
    /** O mesmo prazo do app: depois disto o toque já não mexe no relógio. */
    private static final long CLOCK_MS = 30 * MINUTE;

    private NoticeWidgetRules() {}

    /** O que aconteceu, para o título, o cenário e a cara do foguinho. */
    enum Mood {
        FOCUS_DONE,
        BREAK_DONE,
        REMINDER,
        OTHER,
        NOTHING
    }

    /** `clock` é `focus`, `break` ou vazio (o aviso não diz, quando o relógio foi de outro aparelho). */
    static Mood mood(String tag, boolean reminder, String clock) {
        if (reminder) return Mood.REMINDER;
        if (!"pomodoro".equals(tag)) return Mood.OTHER;
        if ("focus".equals(clock)) return Mood.FOCUS_DONE;
        return "break".equals(clock) ? Mood.BREAK_DONE : Mood.OTHER;
    }

    static boolean shown(long at, long now) {
        return at > 0 && now - at < SHOWN_MS;
    }

    /** Se o botão ainda faz o que diz. */
    static boolean useful(String action, long at, long now) {
        boolean clock = "pause".equals(action) || "more10".equals(action);
        return !clock || now - at < CLOCK_MS;
    }
}
