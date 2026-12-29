package br.secondbrain.app;

import static org.junit.Assert.assertEquals;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.Test;

public class HealthRulesTest {

    private static long[] span(long fromMinute, long toMinute) {
        return new long[] { fromMinute * 60_000, toMinute * 60_000 };
    }

    @Test
    public void somaOsTrechosSemRepetirEDescontaOTempoAcordado() {
        assertEquals(420, HealthRules.asleepMinutes(Arrays.asList(span(0, 420)), Collections.emptyList()));
        // a mesma noite gravada duas vezes, e um cochilo depois
        assertEquals(
            450,
            HealthRules.asleepMinutes(Arrays.asList(span(10, 400), span(0, 420), span(600, 660)), Arrays.asList(span(100, 130)))
        );
        assertEquals(0, HealthRules.asleepMinutes(Collections.emptyList(), Collections.emptyList()));
    }

    @Test
    public void guardaUmBatimentoPorMinutoEmOrdem() {
        List<long[]> kept = HealthRules.perMinute(
            Arrays.asList(new long[] { 130_000, 90 }, new long[] { 5_000, 70 }, new long[] { 50_000, 72 })
        );
        assertEquals(2, kept.size());
        assertEquals(72, kept.get(0)[1]);
        assertEquals(90, kept.get(1)[1]);
    }
}
