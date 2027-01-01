package br.secondbrain.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;
import java.time.Instant;

/**
 * Guarda na Descarga um texto ou link compartilhado por outro app, ou o que a pessoa ditar pelo atalho do ícone. Não
 * tem tela: guarda, avisa e devolve a pessoa ao que ela fazia.
 */
public class CaptureActivity extends Activity {

    private static final int SPEECH = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // recriada com o ditado aberto: a resposta ainda vem
        if (savedInstanceState != null) return;
        Intent intent = getIntent();
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            keep(CaptureRules.compose(intent.getStringExtra(Intent.EXTRA_SUBJECT), text == null ? null : text.toString()));
            finish();
            return;
        }
        try {
            startActivityForResult(VoicePlugin.request(), SPEECH);
        } catch (ActivityNotFoundException noVoice) {
            say("Este celular não tem ditado por voz.");
            finish();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        String text = request == SPEECH && result == RESULT_OK ? VoicePlugin.heard(data) : "";
        if (!text.isEmpty()) keep(text);
        finish();
    }

    private void keep(String whole) {
        if (whole.isEmpty()) {
            say("Não veio nenhum texto para guardar.");
            return;
        }
        String text = CaptureRules.clip(whole);
        CaptureQueue.add(this, text, Instant.now().toString());
        CaptureSender.schedule(this);
        if (CaptureSender.session(this) == null) say("Guardado no celular. Entre no SecondBrain para enviar.");
        else if (!text.equals(whole)) say("Guardado na Descarga, só o começo: o texto era longo demais.");
        else say("Guardado na Descarga");
    }

    private void say(String message) {
        Toast.makeText(getApplicationContext(), message, Toast.LENGTH_SHORT).show();
    }
}
