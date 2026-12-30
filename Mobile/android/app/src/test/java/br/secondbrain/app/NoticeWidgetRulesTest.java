package br.secondbrain.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class NoticeWidgetRulesTest {

    private static final long MINUTE = 60_000;
    private static final long AT = 1_000_000_000L;

    @Test
    public void theNoticeLeavesAfterHalfADay() {
        assertTrue(NoticeWidgetRules.shown(AT, AT + 11 * 60 * MINUTE));
        assertFalse(NoticeWidgetRules.shown(AT, AT + 12 * 60 * MINUTE));
        assertFalse(NoticeWidgetRules.shown(0, AT));
    }

    @Test
    public void clockButtonsLastHalfAnHourAndTheOthersStay() {
        assertTrue(NoticeWidgetRules.useful("pause", AT, AT + 29 * MINUTE));
        assertFalse(NoticeWidgetRules.useful("more10", AT, AT + 30 * MINUTE));
        assertTrue(NoticeWidgetRules.useful("done", AT, AT + 5 * 60 * MINUTE));
    }

    @Test
    public void theMoodFollowsWhatHappened() {
        assertEquals(NoticeWidgetRules.Mood.REMINDER, NoticeWidgetRules.mood("reminder-1", true, ""));
        assertEquals(NoticeWidgetRules.Mood.FOCUS_DONE, NoticeWidgetRules.mood("pomodoro", false, "focus"));
        assertEquals(NoticeWidgetRules.Mood.BREAK_DONE, NoticeWidgetRules.mood("pomodoro", false, "break"));
        assertEquals(NoticeWidgetRules.Mood.OTHER, NoticeWidgetRules.mood("pomodoro", false, ""));
        assertEquals(NoticeWidgetRules.Mood.OTHER, NoticeWidgetRules.mood("vigil", false, ""));
    }
}
