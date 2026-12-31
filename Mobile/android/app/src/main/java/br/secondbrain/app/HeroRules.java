package br.secondbrain.app;

/** Quando o herói flutuante aparece. Não depende do Android, para ser testada sozinha. */
final class HeroRules {

    static final long CHEER_MS = 3_000;
    /** A sincronização pode tirar o foco um pouco antes da hora marcada: ainda é um foco cumprido. */
    private static final long DONE_SLACK_MS = 2_000;
    /** Um foco que acabou há muito tempo (a tela estava apagada) não é comemorado. */
    private static final long DONE_LATE_MS = 60_000;

    enum Show {
        HIDDEN,
        FOCUS,
        CHEER
    }

    /** A partir desta tela do Guardião no mesmo dia, ele deixa a decepção e fica com raiva. */
    static final int INSISTS = 3;

    private long scoldedOn = -1;
    private int scolds;
    private long until;
    private long cheeredAt;
    /** O fim do foco em que a pessoa o mandou embora. */
    private long dismissed;

    /** `endsAt`: o fim do foco em andamento, ou 0 sem foco (a pausa não conta). */
    Show look(long endsAt, long now) {
        if (endsAt > now) {
            until = endsAt;
            cheeredAt = 0;
            return endsAt == dismissed ? Show.HIDDEN : Show.FOCUS;
        }
        if (until > 0) {
            boolean done = now + DONE_SLACK_MS >= until && now < until + DONE_LATE_MS;
            if (done && until != dismissed) cheeredAt = now;
            until = 0;
        }
        return cheeredAt > 0 && now - cheeredAt < CHEER_MS ? Show.CHEER : Show.HIDDEN;
    }

    /** A tela da intenção abriu durante o foco. `true`: a pessoa está insistindo, e ele fica com raiva. */
    boolean scold(boolean escalated, long day) {
        if (day != scoldedOn) scolds = 0;
        scoldedOn = day;
        scolds++;
        return escalated || scolds >= INSISTS;
    }

    /** Arrastado até o ×: só volta no próximo foco. */
    void dismiss() {
        dismissed = until;
        cheeredAt = 0;
    }
}
