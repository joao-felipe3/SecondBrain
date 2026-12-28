package br.secondbrain.app;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;

public class MainActivity extends BridgeActivity {

    static boolean inFront;
    /** O caminho do aviso tocado que ainda não foi aberto. */
    static String tapped;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ServerAddressPlugin.class);
        registerPlugin(NoticesPlugin.class);
        if (savedInstanceState == null) tapped = path(getIntent());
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
        String url = path(intent);
        String host = ServerAddressPlugin.savedHost(this);
        if (url != null && host != null) getBridge().getWebView().loadUrl("https://" + host + url);
    }

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
    }

    @Override
    public void onPause() {
        super.onPause();
        inFront = false;
    }

    /** Só um caminho do próprio app, nunca outro endereço. */
    private static String path(Intent intent) {
        String url = intent == null ? null : intent.getStringExtra("url");
        if (url == null || url.equals("/") || !url.startsWith("/") || url.startsWith("//")) return null;
        return url;
    }
}
