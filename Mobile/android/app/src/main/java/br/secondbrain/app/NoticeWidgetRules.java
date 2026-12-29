package br.secondbrain.app;

/** Até quando o widget mostra um aviso, sem depender do Android, para ser testado sozinho. */
final class NoticeWidgetRules {

    private static final long MINUTE = 60_000;
    /** Um aviso de ontem não é mais o que há para fazer. */
    private static final long SHOWN_MS = 12 * 60 * MINUTE;
    /** O mesmo prazo do app: depois disto o toque já não mexe no relógio. */
    private static final long CLOCK_MS = 30 * MINUTE;

    private NoticeWidgetRules() {}

    static boolean shown(long at, long now) {
        return at > 0 && now - at < SHOWN_MS;
    }

    /** Se o botão ainda faz o que diz. */
    static boolean useful(String action, long at, long now) {
        boolean clock = "pause".equals(action) || "more10".equals(action);
        return !clock || now - at < CLOCK_MS;
    }
}
