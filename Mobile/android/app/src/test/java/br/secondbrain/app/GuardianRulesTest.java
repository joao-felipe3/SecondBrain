package br.secondbrain.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.Iterator;
import org.json.JSONObject;
import org.junit.Test;

public class GuardianRulesTest {

    private static final long NOW = 1_000_000L;
    private static final String INSTAGRAM = "com.instagram.android";
    private final GuardianMemory memory = new GuardianMemory(null);

    private static JSONObject sync(String... extras) throws Exception {
        JSONObject sync = new JSONObject(
            "{'active':true,'softBlock':{'focus':true,'breaks':true},'categories':[{'id':'social','enabled':true," +
            "'sources':[{'matchType':'domain','pattern':'instagram.com'},{'matchType':'app','pattern':'com.exemplo.rede'}]}]}"
        );
        for (String extra : extras) {
            JSONObject more = new JSONObject(extra);
            for (Iterator<String> keys = more.keys(); keys.hasNext(); ) {
                String key = keys.next();
                sync.put(key, more.get(key));
            }
        }
        return sync;
    }

    private static final String RULE =
        "{'rules':[{'id':'r1','name':'Ler','cooldownMinutes':10,'trigger':{'type':'dopamine-source','category':'social'}," +
        "'action':{'type':'show-intention','message':'Ler 1 pagina'}}]}";
    private static final String FOCUS = "{'focus':{'phase':'focus','endsAt':2000000,'taskName':'Redacao'}}";
    private static final String CONTRACT =
        "{'contract':{'id':'c1','startsAt':0,'endsAt':5000000,'categories':['social']}}";
    private static final String LOCK =
        "{'lock':{'windows':[{'startsAt':0,'endsAt':5000000}],'freeAvailable':true," +
        "'sources':[{'matchType':'domain','pattern':'instagram.com','rewardId':'rw1'}]," +
        "'passes':[{'id':'p1','name':'Redes','remainingMs':600000,'runningUntil':null," +
        "'sources':[{'matchType':'domain','pattern':'instagram.com'}]}]}}";
    private static final String ESCALATION = "{'escalation':{'enabled':true,'day':'','hits':{}}}";

    private GuardianRules.Cover cover(JSONObject sync, String app, long now) {
        return GuardianRules.cover(sync, app, now, 0, memory);
    }

    @Test
    public void noFocoCobreOAppDaListaComATarefa() throws Exception {
        JSONObject sync = sync(FOCUS);
        GuardianRules.Cover cover = cover(sync, INSTAGRAM, NOW);
        assertEquals("Redacao", cover.message);
        assertEquals("focus", cover.phase);
        assertFalse(cover.hard);
        assertEquals(2_000_000L, cover.passUntil);
        assertEquals("social", cover(sync, "com.exemplo.rede", NOW).category);
        assertNull(cover(sync, "com.whatsapp", NOW));
    }

    @Test
    public void depoisDeDeixarPassarFicaQuietaAteOFimDaSessao() throws Exception {
        JSONObject sync = sync(FOCUS);
        memory.answer(cover(sync, INSTAGRAM, NOW), "pass", sync, NOW, 0);
        assertNull(cover(sync, INSTAGRAM, NOW + 1));
    }

    @Test
    public void semSessaoARegraValeSoNoHorario() throws Exception {
        JSONObject sync = sync(RULE);
        GuardianRules.Cover cover = cover(sync, INSTAGRAM, NOW);
        assertEquals("Ler 1 pagina", cover.message);
        assertEquals("r1", cover.ruleId);
        assertEquals(NOW + 600_000, cover.passUntil);
        sync.put("activeWindows", new org.json.JSONArray("[{'startsAt':0,'endsAt':10}]"));
        assertNull(cover(sync, INSTAGRAM, NOW));
    }

    @Test
    public void desligadoIgnoradoOuSemRegraNaoMostraNada() throws Exception {
        assertNull(cover(sync(), INSTAGRAM, NOW));
        assertNull(cover(sync(RULE).put("active", false), INSTAGRAM, NOW));
        String ignored = "{'ignored':[{'matchType':'domain','pattern':'instagram.com'}]}";
        assertNull(cover(sync(RULE, ignored), INSTAGRAM, NOW));
    }

    @Test
    public void oContratoNaoDeixaPassarEAEmergenciaOEncerra() throws Exception {
        JSONObject sync = sync(CONTRACT);
        GuardianRules.Cover cover = cover(sync, INSTAGRAM, NOW);
        assertTrue(cover.hard);
        assertEquals("c1", cover.contractId);
        memory.answer(cover, "pass", sync, NOW, 0);
        assertTrue(cover(sync, INSTAGRAM, NOW + 1).hard);
        memory.release(cover, NOW, 0);
        assertNull(cover(sync, INSTAGRAM, NOW + 1));
    }

    @Test
    public void aTravaOfereceOPasseEUmPasseCorrendoAbre() throws Exception {
        GuardianRules.Cover cover = cover(sync(LOCK), INSTAGRAM, NOW);
        assertTrue(cover.hard);
        assertEquals("lock", cover.phase);
        assertEquals(10, cover.passes.getJSONObject(0).getLong("minutes"));
        assertEquals("rw1", cover.freeRewardId);
        assertEquals("focus", cover(sync(LOCK, FOCUS), INSTAGRAM, NOW).heldBy);

        JSONObject open = sync(LOCK);
        open.getJSONObject("lock").getJSONArray("passes").getJSONObject(0).put("runningUntil", NOW + 1000);
        assertNull(cover(open, INSTAGRAM, NOW));
        memory.release(cover, NOW, 0);
        assertNull(cover(sync(LOCK), INSTAGRAM, NOW + 1));
    }

    @Test
    public void aEscaladaEndureceACadaReincidenciaEVoltaNoDiaSeguinte() throws Exception {
        JSONObject sync = sync(ESCALATION);
        GuardianRules.Cover warn = cover(sync, INSTAGRAM, NOW);
        assertEquals("escalation-warn", warn.phase);
        memory.answer(warn, "pass", sync, NOW, 0);
        assertNull(cover(sync, INSTAGRAM, NOW + 1));

        long later = NOW + 16 * 60_000;
        GuardianRules.Cover soft = cover(sync, INSTAGRAM, later);
        assertEquals("escalation-soft", soft.phase);
        memory.answer(soft, "snooze", sync, later, 0);

        GuardianRules.Cover hard = cover(sync, INSTAGRAM, later + 1);
        assertEquals("escalation-hard", hard.phase);
        assertTrue(hard.hard);
        assertEquals("escalation-warn", cover(sync, INSTAGRAM, NOW + 24 * 60 * 60_000).phase);
        memory.release(hard, later + 2, 0);
        assertNull(cover(sync, INSTAGRAM, later + 3));
    }

    @Test
    public void aPausaLimpaCobreOQueNaoTemCategoria() throws Exception {
        String pause = "{'focus':{'phase':'break','endsAt':2000000},'breakDomains':['youtube.com']}";
        GuardianRules.Cover cover = cover(sync(pause), "com.google.android.youtube", NOW);
        assertNull(cover.category);
        assertEquals("break", cover.phase);
    }

    @Test
    public void noNavegadorValeODominioESeusSubdominios() throws Exception {
        assertEquals("instagram.com", GuardianRules.hostOf("www.Instagram.com/reels?x=1"));
        assertEquals("m.youtube.com", GuardianRules.hostOf("https://m.youtube.com/watch"));
        assertNull(GuardianRules.hostOf("receita de bolo"));
        assertNull(GuardianRules.hostOf("chrome://flags"));
        assertEquals("social", cover(sync(FOCUS), "site:m.instagram.com", NOW).category);
        assertNull(cover(sync(FOCUS), "site:naoinstagram.com", NOW));
        assertNull(cover(sync(FOCUS), "com.android.chrome", NOW));
    }

    @Test
    public void oUsuarioSemLoginTemHifenEOCaminhoNaoAceitaBarra() {
        assertTrue(GuardianRules.safeId("default-user"));
        assertTrue(GuardianRules.safeId("507f1f77bcf86cd799439011"));
        assertFalse(GuardianRules.safeId("a/../b"));
        assertFalse(GuardianRules.safeId(""));
    }

    private static JSONObject contract() throws Exception {
        return new JSONObject("{'id':'c1','startsAt':0,'endsAt':3600000}");
    }

    @Test
    public void pausarOuMexerNoRelogioNoContratoFicaRegistradoUmaVez() throws Exception {
        GuardianContract watch = new GuardianContract(null);
        assertTrue(watch.look(contract(), false, false, 0, 0, 1).isEmpty());
        assertTrue(watch.look(contract(), false, false, 59_000, 59_000, 1).isEmpty());
        assertEquals("paused", watch.look(contract(), false, false, 60_000, 60_000, 1).get(0).getString("kind"));
        assertTrue(watch.look(contract(), false, false, 61_000, 61_000, 1).isEmpty());
        // dormir não é mexer no relógio
        assertTrue(watch.look(contract(), true, false, 600_000, 600_000, 1).isEmpty());
        assertEquals("clock-changed", watch.look(null, true, false, 9_000_000, 601_000, 1).get(0).getString("kind"));
    }

    @Test
    public void soContaOGuardiaoParadoPorAcaoDaPessoa() throws Exception {
        GuardianContract watch = new GuardianContract(null);
        watch.look(contract(), true, false, 0, 0, 1);
        String saved = watch.save();
        assertEquals("client-closed", new GuardianContract(saved).back(true, 300_000, 300_000, 1).get(0).getString("kind"));
        // o Android encerrou, o celular reiniciou ou foi coisa de instantes
        assertTrue(new GuardianContract(saved).back(false, 300_000, 300_000, 1).isEmpty());
        assertTrue(new GuardianContract(saved).back(true, 300_000, 300_000, 2).isEmpty());
        assertTrue(new GuardianContract(saved).back(true, 30_000, 30_000, 1).isEmpty());
    }

    @Test
    public void desligarOuPerderOsSitesNoContratoFicaRegistrado() throws Exception {
        GuardianContract watch = new GuardianContract(null);
        watch.look(contract(), true, true, 0, 0, 1);
        assertEquals("extension-off", watch.look(contract(), true, false, 1000, 1000, 1).get(0).getString("kind"));
        assertEquals("client-closed", watch.off(contract(), "desligado", 2000).get(0).getString("kind"));
        assertTrue(watch.off(contract(), "desligado", 3000).isEmpty());
        assertTrue(watch.off(null, "desligado", 4000).isEmpty());
        assertEquals(0, watch.watchedAt());
    }

    @Test
    public void asVisitasViramSinaisEmPartes() throws Exception {
        GuardianVisits visits = new GuardianVisits();
        assertNull(visits.observe(0, "social", INSTAGRAM, false, 0));
        for (long now = 1000; now < 300_000; now += 1000) assertNull(visits.observe(now, "social", INSTAGRAM, false, 0));
        JSONObject part = visits.observe(300_000, "social", INSTAGRAM, false, 0);
        assertEquals(300, part.getLong("durationSeconds"));
        assertFalse(part.has("appOrSite"));
        visits.observe(302_000, "social", INSTAGRAM, false, 0);
        JSONObject rest = visits.observe(303_000, null, "com.whatsapp", false, 0);
        assertTrue(rest.getBoolean("continuation"));
        assertEquals(2, rest.getLong("durationSeconds"));
        visits.observe(400_000, "social", INSTAGRAM, false, 0);
        assertNull(visits.observe(401_000, null, "com.whatsapp", false, 0));
    }

    private static String reserved(long until) {
        return "{'protectedWindow':{'active':true,'untilMs':" + until + ",'silenceDistractions':true}}";
    }

    @Test
    public void tempoProtegidoCobreAsDistracoesSemDizerOMotivo() throws Exception {
        long until = NOW + 60 * 60_000;
        JSONObject s = sync(RULE, reserved(until));
        GuardianRules.Cover cover = cover(s, INSTAGRAM, NOW);
        assertEquals(GuardianRules.PROTECTED, cover.phase);
        assertEquals("Este horário está reservado", cover.message);
        assertFalse(cover.hard);
        assertNull(cover(s, "com.whatsapp", NOW));
        // acabou a janela: volta a regra de sempre
        assertEquals("r1", cover(s, INSTAGRAM, until).ruleId);
        // "deixar passar" vale 15 minutos, e não a janela toda
        memory.answer(cover, "pass", s, NOW, 0);
        assertNull(cover(s, INSTAGRAM, NOW + 1));
        assertEquals(GuardianRules.PROTECTED, cover(s, INSTAGRAM, NOW + 15 * 60_000).phase);
    }

    @Test
    public void tempoProtegidoNaoAbreContratoNemTrava() throws Exception {
        assertEquals(GuardianRules.CONTRACT, cover(sync(CONTRACT, reserved(NOW + 10_000)), INSTAGRAM, NOW).phase);
        assertEquals(GuardianRules.LOCK, cover(sync(LOCK, reserved(NOW + 10_000)), INSTAGRAM, NOW).phase);
    }
}
