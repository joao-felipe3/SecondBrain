package br.secondbrain.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    static boolean inFront;
    /** O caminho do aviso tocado que ainda não foi aberto. */
    static String tapped;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ServerAddressPlugin.class);
        registerPlugin(NoticesPlugin.class);
        registerPlugin(GuardianPlugin.class);
        registerPlugin(HealthPlugin.class);
        registerPlugin(FilesPlugin.class);
        registerPlugin(VoicePlugin.class);
        if (savedInstanceState == null) {
            tapped = path(getIntent());
            dismiss(getIntent());
        }
        // o app só abre o próprio endereço: o que a pessoa escreveu, e nenhum outro
        String host = ServerAddressPlugin.savedHost(this);
        CapConfig.Builder builder = new CapConfig.Builder(this).setInitialFocus(true);
        if (host != null) builder.setAllowNavigation(new String[] { host });
        this.config = builder.create();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    /** Toque num aviso com o app aberto: vai à tela do assunto, como o app do navegador faz. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        dismiss(intent);
        String url = path(intent);
        String host = ServerAddressPlugin.savedHost(this);
        if (url == null || host == null) return;
        WebView web = getBridge().getWebView();
        String clock = clockTap(Uri.parse(url));
        if (clock == null) {
            web.loadUrl("https://" + host + url);
        } else if (web.getUrl() != null && web.getUrl().startsWith("https://" + host + "/")) {
            // sem recarregar: o que está na tela e o relógio continuam como estão
            web.evaluateJavascript(clock, null);
        }
    }

    /** O toque num botão do relógio, contado à página aberta. `null` quando o caminho não é um deles. */
    private static String clockTap(Uri url) {
        String action = url.getQueryParameter("notice");
        if (action == null) return null;
        try {
            JSONObject tap = new JSONObject()
                .put("action", action)
                .put("at", Long.parseLong(url.getQueryParameter("at")))
                .put("taskId", url.getQueryParameter("task"));
            return "window.dispatchEvent(new CustomEvent('secondbrain:notice-action',{detail:" + tap + "}))";
        } catch (JSONException | NumberFormatException broken) {
            return null;
        }
    }

    private void dismiss(Intent intent) {
        String tag = intent.getStringExtra("tag");
        if (tag == null) return;
        NotificationManagerCompat.from(this).cancel(tag, 0);
        NoticeWidget.forget(this, tag);
    }

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
        NoticeWidget.used(this);
        CaptureSender.schedule(this);
    }

    @Override
    public void onPause() {
        super.onPause();
        inFront = false;
        // se a pessoa acabou de entrar, o que esperava por isso já pode ir
        CaptureSender.schedule(this);
    }

    /** Só um caminho do próprio app, nunca outro endereço. */
    private static String path(Intent intent) {
        String url = intent == null ? null : intent.getStringExtra("url");
        if (url == null || url.equals("/") || !url.startsWith("/") || url.startsWith("//")) return null;
        return url;
    }
}
