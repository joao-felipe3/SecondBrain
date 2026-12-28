package br.secondbrain.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ServerAddressPlugin.class);
        // o app só abre o próprio endereço: o que a pessoa escreveu, e nenhum outro
        String host = ServerAddressPlugin.savedHost(this);
        CapConfig.Builder builder = new CapConfig.Builder(this).setInitialFocus(true);
        if (host != null) builder.setAllowNavigation(new String[] { host });
        this.config = builder.create();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
