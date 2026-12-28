package br.secondbrain.app;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** A conta do sono medido, sem depender do Android, para ser testada sozinha. */
final class HealthRules {

    private HealthRules() {}

    /**
     * Minutos dormidos: os trechos de sono juntos, sem contar duas vezes o que se sobrepõe (a pulseira e o celular
     * podem gravar a mesma noite), menos o tempo acordado. Cada trecho é `{inicio, fim}` em milissegundos.
     */
    static long asleepMinutes(List<long[]> sessions, List<long[]> awake) {
        long millis = covered(sessions) - covered(awake);
        return Math.max(0, millis / 60_000);
    }

    private static long covered(List<long[]> spans) {
        List<long[]> sorted = new ArrayList<>(spans);
        sorted.sort(Comparator.comparingLong((long[] span) -> span[0]));
        long total = 0;
        long until = Long.MIN_VALUE;
        for (long[] span : sorted) {
            long from = Math.max(span[0], until);
            if (span[1] > from) total += span[1] - from;
            until = Math.max(until, span[1]);
        }
        return total;
    }
}
