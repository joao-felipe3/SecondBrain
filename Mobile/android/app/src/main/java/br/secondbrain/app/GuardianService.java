package br.secondbrain.app;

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
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.TimeZone;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

/** O Guardião no celular: olha o app que está na frente e, quando as regras pedem, abre a tela da intenção. */
public class GuardianService extends Service {

    private static final String CHANNEL = "guardiao";
    private static final long LOOK_MS = 1_000;
    private static final long SYNC_MS = 30_000;
    private static final long SNOOZE_MS = 5 * 60_000;
    private static final int TIMEOUT_MS = 8_000;

    static final String CHOICE = "br.secondbrain.app.CHOICE";
    static volatile boolean running;
    /** A tela da intenção está aberta. */
    static volatile boolean showing;

    private final Map<String, Long> quiet = new HashMap<>();
    private HandlerThread thread;
    private Handler handler;
    private JSONObject sync;
    private long syncedAt;
    private long lookedAt;
    private String front;
    /** Tela fechada sem resposta: não volta enquanto o mesmo app estiver na frente. */
    private String dismissed;
    private GuardianRules.Cover open;

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("guardian", Context.MODE_PRIVATE);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("guardiao");
        thread.start();
        handler = new Handler(thread.getLooper());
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
        ServiceCompat.startForeground(this, 1, notice(), type);
        if (intent != null && CHOICE.equals(intent.getAction())) {
            String choice = intent.getStringExtra("choice");
            handler.post(() -> decide(choice));
        } else if (!running) {
            running = true;
            handler.post(this::tick);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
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
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice)
            .setContentTitle("Guardião ligado")
            .setContentIntent(app)
            .setOngoing(true)
            .build();
    }

    private void tick() {
        // com a tela apagada não há o que olhar nem por que gastar bateria
        if (getSystemService(PowerManager.class).isInteractive()) {
            long now = System.currentTimeMillis();
            if (now - syncedAt >= SYNC_MS) {
                syncedAt = now;
                synchronize();
            }
            look(now);
        }
        handler.postDelayed(this::tick, LOOK_MS);
    }

    private void look(long now) {
        UsageEvents events = getSystemService(UsageStatsManager.class)
            .queryEvents(lookedAt == 0 ? now - 60_000 : lookedAt, now);
        lookedAt = now;
        UsageEvents.Event event = new UsageEvents.Event();
        while (events != null && events.getNextEvent(event)) {
            if (event.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) front = event.getPackageName();
        }
        if (front == null || front.equals(getPackageName())) return;
        if (!front.equals(dismissed)) dismissed = null;
        if (showing || dismissed != null) return;
        GuardianRules.Cover cover = GuardianRules.cover(sync, front, now, quiet);
        if (cover == null) return;
        open = cover;
        showing = true;
        startActivity(
            new Intent(this, GuardianActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra("message", cover.message)
        );
    }

    private void decide(String choice) {
        showing = false;
        GuardianRules.Cover cover = open;
        open = null;
        if (cover == null || choice == null) return;
        long now = System.currentTimeMillis();
        if (choice.equals("snooze")) quiet.put(cover.key, now + SNOOZE_MS);
        // "voltar" numa sessão não cala: quem voltar ao app vê a tela de novo
        else if (choice.equals("pass") || cover.ruleId != null) quiet.put(cover.key, cover.passUntil);
        if (choice.equals("dismiss")) dismissed = front;
        report(cover, choice);
    }

    /** O registro no histórico do Guardião. Sem rede, se perde: a escolha na tela já valeu. */
    private void report(GuardianRules.Cover cover, String choice) {
        try {
            JSONObject body = new JSONObject()
                .put("clientEventId", UUID.randomUUID().toString())
                .put("category", cover.category)
                .put("choice", choice)
                .put("occurredAt", Instant.now().toString());
            if (cover.ruleId != null) body.put("ruleId", cover.ruleId);
            else body.put("phase", cover.phase);
            call("guardian/interventions", body);
        } catch (Exception offline) {
            // nada a fazer
        }
    }

    private void synchronize() {
        try {
            // o sinal do fuso é o do `getTimezoneOffset` do navegador; `client` não se passa pelo computador
            int offset = -TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60_000;
            String answer = call("guardian/sync?client=phone&tzOffsetMinutes=" + offset, null);
            sync = new JSONObject(answer);
            prefs(this).edit().putString("sync", answer).putBoolean("needsLogin", false).apply();
        } catch (Unauthorized refused) {
            sync = null;
            prefs(this).edit().remove("sync").putBoolean("needsLogin", true).apply();
        } catch (Exception offline) {
            // vale a última sincronização
        }
    }

    private static final class Unauthorized extends Exception {}

    private String call(String path, JSONObject body) throws Exception {
        String host = ServerAddressPlugin.savedHost(this);
        String user = prefs(this).getString("userId", "");
        if (host == null || !user.matches("[A-Za-z0-9]+")) throw new IllegalStateException("sem endereço");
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
            if (status < 200 || status >= 300) throw new IllegalStateException("resposta " + status);
            ByteArrayOutputStream read = new ByteArrayOutputStream();
            try (InputStream in = connection.getInputStream()) {
                byte[] part = new byte[8192];
                for (int size = in.read(part); size > 0; size = in.read(part)) read.write(part, 0, size);
            }
            return new String(read.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            connection.disconnect();
        }
    }
}
