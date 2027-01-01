package br.secondbrain.app;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.TimeZone;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O Guardião no celular: olha o app que está na frente, conta o tempo e abre a tela da intenção. */
public class GuardianService extends Service {

    private static final String CHANNEL = "guardiao";
    private static final long LOOK_MS = 1_000;
    private static final long SYNC_MS = 30_000;
    private static final int TIMEOUT_MS = 8_000;
    /** Sem o servidor por muito tempo, os registros mais velhos saem primeiro. */
    private static final int MAX_QUEUE = 500;

    static final String CHOICE = "br.secondbrain.app.CHOICE";
    static final String TURN_OFF = "br.secondbrain.app.TURN_OFF";
    /** O botão do aviso fixo que mostra ou esconde o herói. */
    private static final String HERO = "br.secondbrain.app.HERO";
    /** Quem pediu para desligar espera o registro sair: a credencial é cancelada logo depois. */
    static volatile Runnable afterOff;
    static volatile boolean running;
    /** A tela da intenção está aberta. */
    static volatile boolean showing;

    private final GuardianVisits visits = new GuardianVisits();
    private final HeroRules hero = new HeroRules();
    private HeroOverlay overlay;
    private HandlerThread thread;
    private Handler handler;
    private GuardianMemory memory;
    private GuardianContract contracts;
    private JSONObject sync;
    private long syncedAt;
    private long lookedAt;
    private String front;
    /** Tela fechada sem resposta: não volta enquanto o mesmo app estiver na frente. */
    private String dismissed;
    private GuardianRules.Cover open;
    /** O app ou site que a tela aberta cobre. */
    private String openOn;

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("guardian", Context.MODE_PRIVATE);
    }

    private static int tz() {
        // o sinal é o do `getTimezoneOffset` do navegador
        return -TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60_000;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("guardiao");
        thread.start();
        handler = new Handler(thread.getLooper());
        overlay = new HeroOverlay(this, prefs(this), () -> handler.post(hero::dismiss));
        memory = new GuardianMemory(prefs(this).getString("memory", null));
        contracts = new GuardianContract(prefs(this).getString("watch", null));
        try {
            String saved = prefs(this).getString("sync", null);
            if (saved != null) sync = new JSONObject(saved);
        } catch (JSONException broken) {
            sync = null;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        if (intent != null && HERO.equals(intent.getAction())) {
            prefs(this).edit().putBoolean("hero", !prefs(this).getBoolean("hero", false)).apply();
        }
        ServiceCompat.startForeground(this, 1, notice(), type);
        if (intent != null && TURN_OFF.equals(intent.getAction())) {
            handler.post(this::turnOff);
            return START_NOT_STICKY;
        }
        if (intent != null && CHOICE.equals(intent.getAction())) {
            String choice = intent.getStringExtra("choice");
            String value = intent.getStringExtra("value");
            handler.post(() -> decide(choice, value));
        } else if (!running) {
            running = true;
            handler.post(this::comeBack);
            handler.post(this::tick);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        overlay.hide();
        handler.removeCallbacksAndMessages(null);
        thread.quitSafely();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private Notification notice() {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Guardião", NotificationManager.IMPORTANCE_MIN);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        PendingIntent app = PendingIntent.getActivity(
            this,
            0,
            new Intent(this, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent toggle = PendingIntent.getService(
            this,
            1,
            new Intent(this, GuardianService.class).setAction(HERO),
            PendingIntent.FLAG_IMMUTABLE
        );
        String label = prefs(this).getBoolean("hero", false) ? "Esconder o herói" : "Mostrar o herói no foco";
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice)
            .setContentTitle("Guardião ligado")
            .setContentIntent(app)
            .addAction(0, label, toggle)
            .setOngoing(true)
            .build();
    }

    private JSONObject contractNow(long now) {
        return sync == null ? null : GuardianRules.contractAt(sync, now, memory);
    }

    private int boot() {
        return Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, 0);
    }

    /** O Android diz por que o app parou. Antes do 11 não dá para saber, e nada é registrado. */
    private boolean stoppedByPerson(long since) {
        if (Build.VERSION.SDK_INT < 30) return false;
        for (ApplicationExitInfo exit : getSystemService(ActivityManager.class)
            .getHistoricalProcessExitReasons(getPackageName(), 0, 5)) {
            if (exit.getTimestamp() < since) break;
            int reason = exit.getReason();
            if (reason == ApplicationExitInfo.REASON_USER_REQUESTED) return true;
            if (reason == ApplicationExitInfo.REASON_USER_STOPPED) return true;
            if (reason == ApplicationExitInfo.REASON_PERMISSION_CHANGE) return true;
        }
        return false;
    }

    private void comeBack() {
        long since = contracts.watchedAt();
        if (since == 0) return;
        breaches(contracts.back(stoppedByPerson(since), System.currentTimeMillis(), SystemClock.elapsedRealtime(), boot()));
    }

    private void watchContract(long now) {
        JSONObject contract = contractNow(now);
        boolean allowed = GuardianPlugin.seesApps(this) && Settings.canDrawOverlays(this);
        if (!allowed) {
            breaches(contracts.off(contract, "permissao", now));
            return;
        }
        boolean active = sync == null || sync.optBoolean("active");
        breaches(contracts.look(contract, active, GuardianBrowser.enabled(this), now, SystemClock.elapsedRealtime(), boot()));
    }

    private void breaches(List<JSONObject> events) {
        if (contracts.changed()) prefs(this).edit().putString("watch", contracts.save()).apply();
        for (JSONObject event : events) add("guardian/contract-events", event);
    }

    /** Desligado no app: com um contrato valendo, fica registrado antes de a credencial sumir. */
    private void turnOff() {
        handler.removeCallbacksAndMessages(null);
        overlay.hide();
        long now = System.currentTimeMillis();
        breaches(contracts.off(contractNow(now), "desligado", now));
        flush();
        // o que não saiu fica na fila para a próxima vez
        prefs(this).edit().remove("on").remove("userId").remove("token").remove("deviceId").remove("sync")
            .remove("needsLogin").apply();
        Runnable done = afterOff;
        afterOff = null;
        if (done != null) done.run();
        stopSelf();
    }

    private void tick() {
        watchContract(System.currentTimeMillis());
        // com a tela apagada não há o que olhar nem por que gastar bateria
        if (getSystemService(PowerManager.class).isInteractive()) {
            long now = System.currentTimeMillis();
            if (now - syncedAt >= SYNC_MS) {
                syncedAt = now;
                flush();
                synchronize();
            }
            look(now);
            followHero(now);
        } else {
            overlay.hide();
            add("signals", visits.close(shares(), tz()));
        }
        handler.postDelayed(this::tick, LOOK_MS);
    }

    /** Só durante o foco, e nunca por cima do próprio SecondBrain nem da tela da intenção. */
    private void followHero(long now) {
        if (!prefs(this).getBoolean("hero", false) || !Settings.canDrawOverlays(this)) {
            overlay.hide();
            return;
        }
        long endsAt = focusEnd();
        HeroRules.Show show = hero.look(endsAt, now);
        if (showing || getPackageName().equals(front)) overlay.hide();
        else overlay.show(show, endsAt);
    }

    /** O fim do foco em andamento, ou 0 sem foco (a pausa não conta). */
    private long focusEnd() {
        JSONObject focus = sync == null ? null : sync.optJSONObject("focus");
        return focus == null || "break".equals(focus.optString("phase")) ? 0 : focus.optLong("endsAt");
    }

    /** O herói que a tela da intenção mostra no lugar do flutuante, ou `null` se ele não está por perto. */
    private String heroFace(GuardianRules.Cover cover, long now) {
        if (!prefs(this).getBoolean("hero", false)) return null;
        if (hero.look(focusEnd(), now) != HeroRules.Show.FOCUS) return null;
        boolean escalated = GuardianRules.ESCALATION_HARD.equals(cover.phase);
        long day = Math.floorDiv(now - tz() * 60_000L, GuardianRules.DAY_MS);
        return (hero.scold(escalated, day) ? HeroClip.ANGRY : HeroClip.SAD).name();
    }

    private boolean shares() {
        return sync != null && sync.optBoolean("shareDetails");
    }

    private void look(long now) {
        UsageEvents events = getSystemService(UsageStatsManager.class)
            .queryEvents(lookedAt == 0 ? now - 60_000 : lookedAt, now);
        lookedAt = now;
        UsageEvents.Event event = new UsageEvents.Event();
        while (events != null && events.getNextEvent(event)) {
            if (event.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) front = event.getPackageName();
        }
        if (front == null) return;
        // no Chrome, o que conta é o site
        String host = GuardianBrowser.PACKAGE.equals(front) ? GuardianBrowser.host : null;
        String seen = host == null ? front : GuardianRules.SITE + host;
        String category = sync != null && sync.optBoolean("active") ? GuardianRules.categoryOf(sync, seen) : null;
        // o site não vai para o servidor, nem com os detalhes ligados
        add("signals", visits.observe(now, category, front, host == null && shares(), tz()));
        if (front.equals(getPackageName())) return;
        if (!seen.equals(dismissed)) dismissed = null;
        if (showing || dismissed != null) return;
        GuardianRules.Cover cover = GuardianRules.cover(sync, seen, now, tz(), memory);
        if (cover == null) return;
        open = cover;
        openOn = seen;
        showing = true;
        startActivity(
            new Intent(this, GuardianActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra("cover", cover.json().toString())
                .putExtra("site", host != null)
                .putExtra("hero", heroFace(cover, now))
        );
    }

    private void decide(String choice, String value) {
        showing = false;
        GuardianRules.Cover cover = open;
        open = null;
        if (cover == null || choice == null) return;
        long now = System.currentTimeMillis();
        if (choice.equals("emergency")) {
            release(cover, value, now);
        } else if (choice.equals("use-pass") || choice.equals("free-pass")) {
            startPass(choice, value);
        } else {
            memory.answer(cover, choice, sync, now, tz());
            // no bloqueio duro a tela volta: fechar não abre o app
            if (choice.equals("dismiss") && !cover.hard) dismissed = openOn;
            report(cover, choice);
        }
        prefs(this).edit().putString("memory", memory.save()).apply();
    }

    /** O registro no histórico do Guardião. A trava não entra: o passe e a emergência têm o seu. */
    private void report(GuardianRules.Cover cover, String choice) {
        if (GuardianRules.LOCK.equals(cover.phase)) return;
        try {
            JSONObject body = event().put("choice", choice);
            if (cover.category != null) body.put("category", cover.category);
            if (cover.ruleId != null) body.put("ruleId", cover.ruleId);
            else body.put("phase", cover.phase);
            add("guardian/interventions", body);
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static JSONObject event() throws JSONException {
        return new JSONObject().put("clientEventId", UUID.randomUUID().toString()).put("occurredAt", Instant.now().toString());
    }

    /** A emergência vale na hora, com ou sem rede; o motivo é opcional. */
    private void release(GuardianRules.Cover cover, String reason, long now) {
        memory.release(cover, now, tz());
        try {
            JSONObject body = event();
            String why = reason == null ? "" : reason.trim();
            if (!why.isEmpty()) body.put("reason", why.substring(0, Math.min(200, why.length())));
            if (GuardianRules.CONTRACT.equals(cover.phase)) {
                add("guardian/contract-events", body.put("contractId", cover.contractId).put("kind", "emergency"));
            } else if (GuardianRules.LOCK.equals(cover.phase)) {
                add("guardian/lock/emergency", body);
            } else {
                add("guardian/escalation/emergency", body.put("tzOffsetMinutes", tz()));
            }
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    /** Só com rede: é o servidor que confere o limite do dia. */
    private void startPass(String kind, String id) {
        if (!GuardianRules.safeId(id)) return;
        try {
            if (kind.equals("use-pass")) call("guardian/lock/passes/" + id + "/start", new JSONObject());
            else call("guardian/lock/free-pass", new JSONObject().put("rewardId", id));
            synchronize();
        } catch (Exception refused) {
            String why = refused instanceof Refused ? refused.getMessage() : "O passe precisa do servidor para começar.";
            new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(this, why, Toast.LENGTH_LONG).show());
        }
    }

    private JSONArray queue() {
        try {
            return new JSONArray(prefs(this).getString("queue", "[]"));
        } catch (JSONException broken) {
            return new JSONArray();
        }
    }

    /** Guarda para enviar e já tenta. */
    private void add(String path, JSONObject body) {
        if (body == null) return;
        try {
            JSONArray queue = queue().put(new JSONObject().put("path", path).put("body", body));
            while (queue.length() > MAX_QUEUE) queue.remove(0);
            prefs(this).edit().putString("queue", queue.toString()).apply();
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
        flush();
    }

    private void flush() {
        JSONArray queue = queue();
        while (queue.length() > 0) {
            JSONObject item = queue.optJSONObject(0);
            try {
                announce(call(item.getString("path"), item.getJSONObject("body")));
            } catch (Refused refused) {
                // mandar de novo daria no mesmo
            } catch (Exception offline) {
                break;
            }
            queue.remove(0);
        }
        prefs(this).edit().putString("queue", queue.toString()).apply();
    }

    /** Os avisos de cota que um registro causou. */
    private void announce(String answer) {
        try {
            JSONArray notices = new JSONObject(answer).optJSONArray("notices");
            for (int i = 0; notices != null && i < notices.length(); i++) {
                JSONObject notice = notices.getJSONObject(i);
                String tag = "quota-" + notice.optString("category");
                String title = notice.optString("title");
                Notices.post(this, tag, Notices.builder(this, tag, title, notice.optString("message"), null, null));
            }
        } catch (JSONException notJson) {
            // a resposta sem corpo não traz aviso
        }
    }

    private void synchronize() {
        try {
            // `client` não se passa pelo computador
            String answer = call("guardian/sync?client=phone&tzOffsetMinutes=" + tz(), null);
            sync = new JSONObject(answer);
            prefs(this).edit().putString("sync", answer).putBoolean("needsLogin", false).apply();
        } catch (Unauthorized refused) {
            sync = null;
            prefs(this).edit().remove("sync").putBoolean("needsLogin", true).apply();
        } catch (Exception offline) {
            // vale a última sincronização; o motivo fica no registro do Android, sem endereço nem credencial
            Log.w("Guardiao", "sincronização falhou: " + offline.getClass().getSimpleName());
        }
    }

    private static final class Unauthorized extends Exception {}

    /** O servidor recusou o pedido em si, e diz por quê. */
    private static final class Refused extends Exception {

        Refused(String message) {
            super(message);
        }
    }

    private String call(String path, JSONObject body) throws Exception {
        String host = ServerAddressPlugin.savedHost(this);
        String user = prefs(this).getString("userId", "");
        if (host == null || !GuardianRules.safeId(user)) throw new IllegalStateException("sem endereço");
        URL url = new URL("https://" + host + "/api/monitoring/" + user + "/" + path);
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        try {
            // um desvio levaria a credencial para outro endereço
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            String token = prefs(this).getString("token", null);
            if (token != null) connection.setRequestProperty("authorization", "Bearer " + token);
            if (body != null) {
                connection.setRequestMethod("POST");
                connection.setRequestProperty("content-type", "application/json");
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = connection.getResponseCode();
            if (status == 401) throw new Unauthorized();
            if (status == 400 || status == 404 || status == 409) throw new Refused(reasonOf(connection.getErrorStream()));
            if (status < 200 || status >= 300) throw new IllegalStateException("resposta " + status);
            return read(connection.getInputStream());
        } finally {
            connection.disconnect();
        }
    }

    private static String reasonOf(InputStream error) {
        try {
            return new JSONObject(read(error)).optString("message", "Não deu certo agora.");
        } catch (Exception unreadable) {
            return "Não deu certo agora.";
        }
    }

    private static String read(InputStream in) throws Exception {
        try (InputStream stream = in) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] part = new byte[8192];
            for (int size = stream.read(part); size > 0; size = stream.read(part)) bytes.write(part, 0, size);
            return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
