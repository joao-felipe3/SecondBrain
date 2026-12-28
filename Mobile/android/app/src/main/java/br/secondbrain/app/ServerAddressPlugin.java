package br.secondbrain.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Guarda o nome do servidor de casa, que entra na lista do que o app pode abrir. A lista é lida quando a tela é
 * criada; por isso, ao mudar o endereço, a tela nasce de novo.
 */
@CapacitorPlugin(name = "ServerAddress")
public class ServerAddressPlugin extends Plugin {

    private static final String KEY = "host";
    /** Só nomes do Tailscale, inteiros: nada de curinga. */
    private static final Pattern HOST = Pattern.compile("[a-z0-9-]+(\\.[a-z0-9-]+)*\\.ts\\.net");

    static String savedHost(Context context) {
        return prefs(context).getString(KEY, null);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("server", Context.MODE_PRIVATE);
    }

    /** `restarting`: o endereço mudou e a tela vai recarregar já com ele liberado. */
    @PluginMethod
    public void allow(PluginCall call) {
        String host = call.getString("host", "").toLowerCase(Locale.ROOT);
        if (!HOST.matcher(host).matches()) {
            call.reject("Endereço que o app não abre.");
            return;
        }
        boolean changed = !host.equals(savedHost(getContext()));
        if (changed) prefs(getContext()).edit().putString(KEY, host).commit();
        JSObject result = new JSObject();
        result.put("restarting", changed);
        call.resolve(result);
        if (changed) getActivity().runOnUiThread(() -> getActivity().recreate());
    }
}
