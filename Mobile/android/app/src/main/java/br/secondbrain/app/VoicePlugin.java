package br.secondbrain.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

/**
 * O ditado do próprio Android, que a tela do app não tem. Quem ouve é o serviço de voz do celular, então o app não
 * pede o microfone.
 */
@CapacitorPlugin(name = "Voice")
public class VoicePlugin extends Plugin {

    static Intent request() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
    }

    /** O texto mais provável, ou vazio. */
    static String heard(Intent data) {
        ArrayList<String> options = data == null ? null : data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        return options == null || options.isEmpty() ? "" : options.get(0).trim();
    }

    /** Devolve `text`, vazio quando a pessoa desistiu. */
    @PluginMethod
    public void listen(PluginCall call) {
        try {
            startActivityForResult(call, request(), "answered");
        } catch (ActivityNotFoundException noVoice) {
            call.reject("Este celular não tem ditado por voz.", "unsupported");
        }
    }

    @ActivityCallback
    private void answered(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject answer = new JSObject();
        answer.put("text", result.getResultCode() == Activity.RESULT_OK ? heard(result.getData()) : "");
        call.resolve(answer);
    }
}
