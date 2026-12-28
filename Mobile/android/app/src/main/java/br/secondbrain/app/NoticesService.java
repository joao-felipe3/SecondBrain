package br.secondbrain.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.util.Base64;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/** Recebe o aviso cifrado, abre com a chave deste aparelho e o mostra. */
public class NoticesService extends FirebaseMessagingService {

    private static final String CHANNEL = "avisos";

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
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Avisos", NotificationManager.IMPORTANCE_HIGH);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);

        Intent intent = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        // com `stay`, basta trazer o app para a frente
        if (!data.optBoolean("stay")) intent.putExtra("url", data.optString("url", "/"));
        PendingIntent tap = PendingIntent.getActivity(
            this,
            tag.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice)
            .setContentTitle(notice.optString("title"))
            .setContentText(notice.optString("body"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(notice.optString("body")))
            .setContentIntent(tap)
            .setAutoCancel(true)
            // um aviso que só troca o anterior da mesma `tag` não toca de novo
            .setOnlyAlertOnce(!notice.optBoolean("renotify"));
        try {
            NotificationManagerCompat.from(this).notify(tag, 0, builder.build());
        } catch (SecurityException withoutPermission) {
            return;
        }
        NoticesPlugin.prefs(this)
            .edit()
            .putString("shownTag", tag)
            .putLong("shownAt", System.currentTimeMillis())
            .apply();
    }
}
