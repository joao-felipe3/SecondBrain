package br.secondbrain.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Base64;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.messaging.FirebaseMessaging;
import java.security.SecureRandom;

/** O que a página usa para os avisos: permissão, inscrição deste aparelho e o último aviso mostrado. */
@CapacitorPlugin(
    name = "Notices",
    permissions = { @Permission(alias = "notices", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class NoticesPlugin extends Plugin {

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("notices", Context.MODE_PRIVATE);
    }

    private boolean allowed() {
        return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
    }

    @PluginMethod
    public void state(PluginCall call) {
        JSObject result = new JSObject();
        result.put("permission", allowed() ? "granted" : "default");
        result.put("endpoint", prefs(getContext()).getString("endpoint", null));
        result.put("shownTag", prefs(getContext()).getString("shownTag", null));
        result.put("shownAt", prefs(getContext()).getLong("shownAt", 0));
        call.resolve(result);
    }

    /** Pede a permissão, se preciso, e devolve o endereço deste aparelho e a chave que abre os avisos. */
    @PluginMethod
    public void register(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notices") != PermissionState.GRANTED) {
            requestPermissionForAlias("notices", call, "answered");
            return;
        }
        subscribe(call);
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        subscribe(call);
    }

    private void subscribe(PluginCall call) {
        if (!allowed()) {
            call.reject("denied", "denied");
            return;
        }
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                if (!task.isSuccessful()) {
                    call.reject("push-service", "push-service");
                    return;
                }
                SharedPreferences saved = prefs(getContext());
                String key = saved.getString("key", null);
                if (key == null) {
                    byte[] bytes = new byte[32];
                    new SecureRandom().nextBytes(bytes);
                    key = Base64.encodeToString(bytes, Base64.NO_WRAP);
                }
                String endpoint = "fcm:" + task.getResult();
                saved.edit().putString("key", key).putString("endpoint", endpoint).apply();
                JSObject result = new JSObject();
                result.put("endpoint", endpoint);
                result.put("key", key);
                call.resolve(result);
            });
        } catch (IllegalStateException noFirebase) {
            // APK montado sem o `google-services.json`
            call.reject("unsupported", "unsupported");
        }
    }

    @PluginMethod
    public void unregister(PluginCall call) {
        prefs(getContext()).edit().clear().apply();
        NoticeWidget.refresh(getContext());
        try {
            FirebaseMessaging.getInstance().deleteToken();
        } catch (IllegalStateException noFirebase) {
            // nada a cancelar
        }
        call.resolve();
    }

    /** O caminho do aviso tocado com o app fechado, uma vez só. */
    @PluginMethod
    public void takeTapped(PluginCall call) {
        JSObject result = new JSObject();
        result.put("url", MainActivity.tapped);
        MainActivity.tapped = null;
        call.resolve(result);
    }
}
