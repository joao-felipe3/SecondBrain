package br.secondbrain.app;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.TreeMap;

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

    /** Uma leitura de batimento por minuto, a última dele, em ordem: a caminhada grava uma por segundo. */
    static List<long[]> perMinute(List<long[]> samples) {
        TreeMap<Long, long[]> minutes = new TreeMap<>();
        for (long[] sample : samples) {
            long[] kept = minutes.get(sample[0] / 60_000);
            if (kept == null || sample[0] >= kept[0]) minutes.put(sample[0] / 60_000, sample);
        }
        return new ArrayList<>(minutes.values());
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
