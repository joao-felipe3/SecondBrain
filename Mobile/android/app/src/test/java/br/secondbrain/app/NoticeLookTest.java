package br.secondbrain.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class NoticeLookTest {

    @Test
    public void eachNoticeHasItsSubjectAndPose() {
        check("pomodoro", "focus", NoticeLook.Subject.FOCUS, NoticeLook.Pose.PARTY);
        check("pomodoro", "break", NoticeLook.Subject.FOCUS, NoticeLook.Pose.READ);
        check("reminder-1", "", NoticeLook.Subject.REMINDER, NoticeLook.Pose.READ);
        check("shutdown", "", NoticeLook.Subject.DAY, NoticeLook.Pose.SLEEP);
        check("kitchen-thaw", "", NoticeLook.Subject.KITCHEN, NoticeLook.Pose.MARSHMALLOW);
        check("vigil-ultradian-break", "", NoticeLook.Subject.FOCUS, NoticeLook.Pose.TEA);
        check("vigil-rule", "", NoticeLook.Subject.VIGIL, NoticeLook.Pose.WAVE);
        check("quota-video", "", NoticeLook.Subject.GUARDIAN, NoticeLook.Pose.WAVE);
        check("threat-1", "", NoticeLook.Subject.GUILD, NoticeLook.Pose.WORRIED);
        // não é um lembrete da pessoa
        check("reminder-problem", "", NoticeLook.Subject.PLAIN, NoticeLook.Pose.WORRIED);
    }

    @Test
    public void thePictureNeverTellsWhatTheTextHides() {
        for (String tag : new String[] { "pomodoro", "reminder-1", "kitchen-thaw", "due-items", "vigil-rule", "shutdown" }) {
            NoticeLook look = NoticeLook.of(tag, "focus", true);
            assertEquals(NoticeLook.Subject.PLAIN, look.subject);
            assertEquals(NoticeLook.Pose.WAVE, look.pose);
        }
        for (String tag : new String[] { "relationship-reminder-2027-01-01", "body-measurements", "something-new" }) {
            check(tag, "", NoticeLook.Subject.PLAIN, NoticeLook.Pose.WAVE);
        }
    }

    @Test
    public void restAndPressureHappenAtNight() {
        assertTrue(NoticeLook.of("shutdown", "", false).calm());
        assertTrue(NoticeLook.of("threat", "", false).calm());
        assertFalse(NoticeLook.of("pomodoro", "focus", false).calm());
    }

    private static void check(String tag, String clock, NoticeLook.Subject subject, NoticeLook.Pose pose) {
        NoticeLook look = NoticeLook.of(tag, clock, false);
        assertEquals(tag, subject, look.subject);
        assertEquals(tag, pose, look.pose);
    }
}
