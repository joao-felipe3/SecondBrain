package br.secondbrain.app;

/** A cor, o assunto e a pose do foguinho em cada aviso, sem depender do Android, para ser testado sozinho. */
final class NoticeLook {

    enum Subject {
        FOCUS("Foco", 0xFFE8742A),
        REMINDER("Lembretes", 0xFFC9A227),
        DAY("Rotina", 0xFF6B7FD7),
        KITCHEN("Cozinha", 0xFF7FA650),
        DUE("Vencimentos", 0xFFC9A227),
        VIGIL("Vigília", 0xFF4FA3A5),
        GUARDIAN("Guardião", 0xFF4FA3A5),
        GUILD("Guilda", 0xFFB5473C),
        /** Não conta do que se trata: serve para o modo privado e para os avisos que já são discretos. */
        PLAIN("", 0xFFE8742A);

        final String label;
        final int color;

        Subject(String label, int color) {
            this.label = label;
            this.color = color;
        }
    }

    enum Pose {
        PARTY,
        READ,
        SLEEP,
        WAVE,
        TEA,
        WORRIED,
        MARSHMALLOW,
        STRETCH
    }

    final Subject subject;
    final Pose pose;

    private NoticeLook(Subject subject, Pose pose) {
        this.subject = subject;
        this.pose = pose;
    }

    /** A torre à noite para o descanso e o aperto; o mural para o resto. */
    boolean calm() {
        return pose == Pose.SLEEP || pose == Pose.WORRIED;
    }

    /** `clock` é `focus`, `break` ou vazio. Um aviso que esta versão não conhece fica sem assunto. */
    static NoticeLook of(String tag, String clock, boolean plain) {
        if (plain) return new NoticeLook(Subject.PLAIN, Pose.WAVE);
        if (tag.equals("pomodoro")) {
            if (clock.equals("focus")) return new NoticeLook(Subject.FOCUS, Pose.PARTY);
            return new NoticeLook(Subject.FOCUS, clock.equals("break") ? Pose.READ : Pose.WAVE);
        }
        if (tag.equals("effort")) return new NoticeLook(Subject.FOCUS, Pose.STRETCH);
        if (tag.equals("reminder-problem")) return new NoticeLook(Subject.PLAIN, Pose.WORRIED);
        if (tag.startsWith("reminder-")) return new NoticeLook(Subject.REMINDER, Pose.READ);
        if (tag.equals("shutdown")) return new NoticeLook(Subject.DAY, Pose.SLEEP);
        if (tag.startsWith("anchor-")) return new NoticeLook(Subject.DAY, Pose.TEA);
        if (tag.startsWith("kitchen-")) return new NoticeLook(Subject.KITCHEN, Pose.MARSHMALLOW);
        if (tag.equals("due-items")) return new NoticeLook(Subject.DUE, Pose.WAVE);
        if (tag.equals("vigil-ultradian-break")) return new NoticeLook(Subject.FOCUS, Pose.TEA);
        if (tag.startsWith("vigil-")) return new NoticeLook(Subject.VIGIL, Pose.WAVE);
        if (tag.startsWith("quota-")) return new NoticeLook(Subject.GUARDIAN, Pose.WAVE);
        if (tag.equals("roguelite-retreat")) return new NoticeLook(Subject.GUILD, Pose.MARSHMALLOW);
        if (tag.startsWith("threat")) return new NoticeLook(Subject.GUILD, Pose.WORRIED);
        return new NoticeLook(Subject.PLAIN, Pose.WAVE);
    }
}
