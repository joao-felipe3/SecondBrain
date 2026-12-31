package br.secondbrain.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import br.secondbrain.app.HeroRules.Show;
import org.junit.Test;

public class HeroRulesTest {

    private static final long END = 1_000_000_000L;

    @Test
    public void appearsOnlyWhileTheFocusRunsAndCheersItsEnd() {
        HeroRules hero = new HeroRules();
        assertEquals(Show.HIDDEN, hero.look(0, END - 60_000));
        assertEquals(Show.FOCUS, hero.look(END, END - 60_000));
        assertEquals(Show.CHEER, hero.look(END, END));
        assertEquals(Show.CHEER, hero.look(0, END + 2_000));
        assertEquals(Show.HIDDEN, hero.look(0, END + HeroRules.CHEER_MS));
    }

    @Test
    public void aPausedFocusOrOneThatEndedLongAgoIsNotCheered() {
        HeroRules hero = new HeroRules();
        hero.look(END, END - 60_000);
        assertEquals(Show.HIDDEN, hero.look(0, END - 30_000));
        hero.look(END, END - 20_000);
        assertEquals(Show.HIDDEN, hero.look(0, END + 120_000));
    }

    @Test
    public void heIsAngryOnlyWhenThePersonInsistsOnTheSameDay() {
        HeroRules hero = new HeroRules();
        assertFalse(hero.scold(false, 1));
        assertFalse(hero.scold(false, 1));
        assertTrue(hero.scold(false, 1));
        assertFalse(hero.scold(false, 2));
        assertTrue(hero.scold(true, 2));
    }

    @Test
    public void onceDismissedItComesBackOnlyInTheNextFocus() {
        HeroRules hero = new HeroRules();
        hero.look(END, END - 60_000);
        hero.dismiss();
        assertEquals(Show.HIDDEN, hero.look(END, END - 50_000));
        assertEquals(Show.HIDDEN, hero.look(0, END));
        assertEquals(Show.FOCUS, hero.look(END + 900_000, END + 1_000));
    }
}
