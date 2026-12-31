package br.secondbrain.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Salva um arquivo de texto onde a pessoa escolher. A tela do app não baixa arquivos como o navegador, e o seletor do
 * Android não pede permissão nenhuma: só o arquivo escolhido fica acessível.
 */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    /**
     * O Android guarda os dados da chamada no estado da tela enquanto o seletor está aberto, e esse estado não passa de
     * cerca de 500 KB: com o texto ali, o app fecha e o arquivo fica vazio. Por isso o texto espera aqui.
     */
    private String pending;

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("Falta o nome ou o conteúdo.");
            return;
        }
        pending = text;
        call.getData().remove("text");
        Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/json"))
            .putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, pick, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        String text = pending;
        pending = null;
        if (call == null) return;
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.reject("cancelado", "CANCELLED");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null || text == null) throw new IOException("sem acesso ao arquivo");
            out.write(text.getBytes(StandardCharsets.UTF_8));
            call.resolve();
        } catch (IOException | SecurityException failed) {
            call.reject("Não deu para gravar o arquivo.");
        }
    }
}
