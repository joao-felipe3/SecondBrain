package br.secondbrain.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class CaptureRulesTest {

    private static final String LINK = "https://exemplo.com/artigo";

    private static String repeat(String piece, int times) {
        return new String(new char[times]).replace("\0", piece);
    }

    @Test
    public void theTitleOfThePageComesBeforeTheLink() {
        assertEquals("Um artigo\n" + LINK, CaptureRules.compose(" Um artigo ", LINK));
        assertEquals(LINK, CaptureRules.compose(null, LINK));
        assertEquals("Só o assunto", CaptureRules.compose("Só o assunto", null));
        assertEquals("", CaptureRules.compose(null, "  "));
    }

    @Test
    public void aTitleAlreadyInTheTextIsNotRepeated() {
        String text = "Veja Um artigo: " + LINK;
        assertEquals(text, CaptureRules.compose("Um artigo", text));
    }

    @Test
    public void onlyWhatFitsIsKept() {
        assertEquals("curto", CaptureRules.clip("curto"));
        String cut = CaptureRules.clip(repeat("a", 3000));
        assertEquals(CaptureRules.MAX_CHARS, cut.length());
        assertTrue(cut.endsWith("a…"));
        // um emoji na beirada sai inteiro
        String emoji = CaptureRules.clip(repeat("a", CaptureRules.MAX_CHARS - 2) + "😀😀");
        assertTrue(emoji.endsWith("a…"));
    }

    @Test
    public void whatDidNotArriveStaysInTheQueue() {
        assertEquals(CaptureRules.Next.SENT, CaptureRules.after(201));
        assertEquals(CaptureRules.Next.SIGN_IN, CaptureRules.after(401));
        assertEquals(CaptureRules.Next.RETRY, CaptureRules.after(0));
        assertEquals(CaptureRules.Next.RETRY, CaptureRules.after(502));
        assertEquals(CaptureRules.Next.SKIP, CaptureRules.after(400));
        // um redirecionamento não é o servidor de casa respondendo
        assertEquals(CaptureRules.Next.SKIP, CaptureRules.after(302));
    }
}
