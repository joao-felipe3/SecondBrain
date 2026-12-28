package br.secondbrain.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;
import org.junit.Test;

public class GuardianRulesTest {

    private static final long NOW = 1_000_000L;
    private static final String INSTAGRAM = "com.instagram.android";
    private final Map<String, Long> quiet = new HashMap<>();

    private static JSONObject sync(String extra) throws Exception {
        JSONObject sync = new JSONObject(
            "{'active':true,'softBlock':{'focus':true,'breaks':true},'categories':[{'id':'social','enabled':true," +
            "'sources':[{'matchType':'domain','pattern':'instagram.com'},{'matchType':'app','pattern':'com.exemplo.rede'}]}]}"
        );
        JSONObject more = new JSONObject(extra);
        for (java.util.Iterator<String> keys = more.keys(); keys.hasNext(); ) {
            String key = keys.next();
            sync.put(key, more.get(key));
        }
        return sync;
    }

    private static final String RULE =
        "{'rules':[{'id':'r1','name':'Ler','cooldownMinutes':10,'trigger':{'type':'dopamine-source','category':'social'}," +
        "'action':{'type':'show-intention','message':'Ler 1 pagina'}}]}";

    @Test
    public void noFocoCobreOAppDaListaComATarefa() throws Exception {
        JSONObject sync = sync("{'focus':{'phase':'focus','endsAt':2000000,'taskName':'Redacao'}}");
        GuardianRules.Cover cover = GuardianRules.cover(sync, INSTAGRAM, NOW, quiet);
        assertEquals("Redacao", cover.message);
        assertEquals("focus", cover.phase);
        assertNull(cover.ruleId);
        assertEquals(2_000_000L, cover.passUntil);
        assertEquals("social", GuardianRules.cover(sync, "com.exemplo.rede", NOW, quiet).category);
        assertNull(GuardianRules.cover(sync, "com.whatsapp", NOW, quiet));
    }

    @Test
    public void depoisDeDeixarPassarFicaQuietaAteOFimDaSessao() throws Exception {
        JSONObject sync = sync("{'focus':{'phase':'focus','endsAt':2000000}}");
        quiet.put(GuardianRules.cover(sync, INSTAGRAM, NOW, quiet).key, 2_000_000L);
        assertNull(GuardianRules.cover(sync, INSTAGRAM, NOW + 1, quiet));
    }

    @Test
    public void semSessaoARegraValeSoNoHorario() throws Exception {
        JSONObject sync = sync(RULE);
        GuardianRules.Cover cover = GuardianRules.cover(sync, INSTAGRAM, NOW, quiet);
        assertEquals("Ler 1 pagina", cover.message);
        assertEquals("r1", cover.ruleId);
        assertEquals(NOW + 600_000, cover.passUntil);
        sync.put("activeWindows", new org.json.JSONArray("[{'startsAt':0,'endsAt':10}]"));
        assertNull(GuardianRules.cover(sync, INSTAGRAM, NOW, quiet));
    }

    @Test
    public void desligadoIgnoradoOuSemRegraNaoMostraNada() throws Exception {
        assertNull(GuardianRules.cover(sync("{}"), INSTAGRAM, NOW, quiet));
        assertNull(GuardianRules.cover(sync(RULE).put("active", false), INSTAGRAM, NOW, quiet));
        JSONObject ignored = sync(RULE);
        ignored.put("ignored", new org.json.JSONArray("[{'matchType':'domain','pattern':'instagram.com'}]"));
        assertNull(GuardianRules.cover(ignored, INSTAGRAM, NOW, quiet));
    }
}
