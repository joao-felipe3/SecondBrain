package br.secondbrain.app;

import android.util.Base64;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/** Recebe o aviso cifrado, abre com a chave deste aparelho e o mostra. */
public class NoticesService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(RemoteMessage message) {
        String key = NoticesPlugin.prefs(this).getString("key", null);
        if (key == null) return;
        try {
            show(new JSONObject(open(key, message.getData().get("iv"), message.getData().get("data"))));
        } catch (Exception error) {
            // sem o conteúdo no registro do aparelho
            Log.w("Notices", "Aviso que não deu para abrir: " + error.getClass().getSimpleName());
        }
    }

    private static String open(String key, String iv, String data) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(
            Cipher.DECRYPT_MODE,
            new SecretKeySpec(Base64.decode(key, Base64.DEFAULT), "AES"),
            new GCMParameterSpec(128, Base64.decode(iv, Base64.DEFAULT))
        );
        return new String(cipher.doFinal(Base64.decode(data, Base64.DEFAULT)), StandardCharsets.UTF_8);
    }

    private void show(JSONObject notice) {
        JSONObject data = notice.optJSONObject("data");
        if (data == null) data = new JSONObject();
        // com o app na frente da pessoa, o cartão já aparece ali
        if (data.has("card") && MainActivity.inFront) return;

        String tag = notice.optString("tag", "secondbrain");
        // com `stay`, basta trazer o app para a frente
        String url = data.optBoolean("stay") ? null : data.optString("url", "/");
        NotificationCompat.Builder builder = Notices.builder(
            this,
            tag,
            notice.optString("title"),
            notice.optString("body"),
            url,
            data
        )
            // um aviso que só troca o anterior da mesma `tag` não toca de novo
            .setOnlyAlertOnce(!notice.optBoolean("renotify") && !data.has("reminderKey"));
        Notices.addButtons(this, builder, tag, data);
        NoticeWidget.show(this, tag, notice.optString("title"), notice.optString("body"), data);
        if (!Notices.post(this, tag, builder)) return;
        NoticesPlugin.prefs(this)
            .edit()
            .putString("shownTag", tag)
            .putLong("shownAt", System.currentTimeMillis())
            .apply();
    }
}
