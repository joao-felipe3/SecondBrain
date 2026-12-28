package br.secondbrain.app;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Process;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** O que a página usa para ligar o Guardião: as duas permissões do Android e a credencial deste aparelho. */
@CapacitorPlugin(name = "Guardian")
public class GuardianPlugin extends Plugin {

    static boolean seesApps(Context context) {
        AppOpsManager ops = context.getSystemService(AppOpsManager.class);
        int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    /** Ligado pela pessoa e com as duas permissões. */
    static void startIfOn(Context context) {
        if (!GuardianService.prefs(context).getBoolean("on", false)) return;
        if (!seesApps(context) || !Settings.canDrawOverlays(context)) return;
        ContextCompat.startForegroundService(context, new Intent(context, GuardianService.class));
    }

    @PluginMethod
    public void status(PluginCall call) {
        startIfOn(getContext());
        JSObject result = new JSObject();
        result.put("usage", seesApps(getContext()));
        result.put("overlay", Settings.canDrawOverlays(getContext()));
        result.put("on", GuardianService.prefs(getContext()).getBoolean("on", false));
        result.put("needsLogin", GuardianService.prefs(getContext()).getBoolean("needsLogin", false));
        result.put("deviceId", GuardianService.prefs(getContext()).getString("deviceId", null));
        call.resolve(result);
    }

    /** Abre a tela do Android onde a permissão é dada: `usage` ou `overlay`. */
    @PluginMethod
    public void ask(PluginCall call) {
        boolean usage = "usage".equals(call.getString("permission"));
        Intent intent = new Intent(usage ? Settings.ACTION_USAGE_ACCESS_SETTINGS : Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
        if (!usage) intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        getActivity().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void start(PluginCall call) {
        GuardianService.prefs(getContext())
            .edit()
            .clear()
            .putBoolean("on", true)
            .putString("userId", call.getString("userId", ""))
            .putString("token", call.getString("token"))
            .putString("deviceId", call.getString("deviceId"))
            .apply();
        startIfOn(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), GuardianService.class));
        GuardianService.prefs(getContext()).edit().clear().apply();
        call.resolve();
    }
}
