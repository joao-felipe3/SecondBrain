package br.secondbrain.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.webkit.CookieManager;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/**
 * Envia à Descarga o que foi capturado, com a sessão em que a pessoa entrou no app. Quem marca a hora é o Android:
 * espera a internet, tenta de novo se o servidor não responder e sobrevive a reiniciar o celular.
 */
public class CaptureSender extends JobService {

    private static final int JOB = 1713;
    private static final int TIMEOUT_MS = 10_000;
    private static final long RETRY_MS = 30_000;
    private static final String PATH = "/api/cognitive/default-user/brain-dump";

    /** Uma por envio: agendar de novo interrompe o que está em andamento. */
    private AtomicBoolean stopped = new AtomicBoolean();

    /** Não faz nada com a fila vazia. */
    static void schedule(Context context) {
        if (CaptureQueue.waiting(context).isEmpty()) return;
        JobInfo job = new JobInfo.Builder(JOB, new ComponentName(context, CaptureSender.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setBackoffCriteria(RETRY_MS, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
            .setPersisted(true)
            .build();
        context.getSystemService(JobScheduler.class).schedule(job);
    }

    /** O login do app, ou `null`. */
    static String session(Context context) {
        String host = ServerAddressPlugin.savedHost(context);
        String cookies = host == null ? null : CookieManager.getInstance().getCookie("https://" + host + PATH);
        return cookies != null && cookies.contains("sb_session=") ? cookies : null;
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        String host = ServerAddressPlugin.savedHost(this);
        String cookie = session(this);
        // sem endereço ou sem login, o app reagenda quando for aberto
        if (host == null || cookie == null) return false;
        AtomicBoolean mine = new AtomicBoolean();
        stopped = mine;
        new Thread(() -> {
            boolean again = sendAll(host, cookie, mine);
            if (!mine.get()) jobFinished(params, again);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        stopped.set(true);
        return true;
    }

    /** `true` quando vale tentar de novo mais tarde. */
    private boolean sendAll(String host, String cookie, AtomicBoolean cancelled) {
        // o que for capturado durante o envio agenda outro
        for (JSONObject item : CaptureQueue.waiting(this)) {
            if (cancelled.get()) return true;
            switch (CaptureRules.after(send(host, cookie, item))) {
                case SENT -> CaptureQueue.remove(this, item.optString("clientId"));
                case RETRY -> {
                    return true;
                }
                case SIGN_IN -> {
                    return false;
                }
                case SKIP -> {
                    // fica na fila
                }
            }
        }
        return false;
    }

    private static int send(String host, String cookie, JSONObject item) {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) new URL("https://" + host + PATH).openConnection();
            connection.setRequestMethod("POST");
            connection.setRequestProperty("content-type", "application/json");
            connection.setRequestProperty("cookie", cookie);
            // a sessão só vai para o servidor de casa
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(item.toString().getBytes(StandardCharsets.UTF_8));
            }
            return connection.getResponseCode();
        } catch (Exception unreachable) {
            return 0;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
