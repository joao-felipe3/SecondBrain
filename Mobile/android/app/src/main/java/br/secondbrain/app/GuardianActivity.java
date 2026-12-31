package br.secondbrain.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Browser;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A tela da intenção: lembra o que a pessoa quer fazer e deixa escolher. Ela lembra, não prende. */
public class GuardianActivity extends Activity {

    /** Sem resposta, a tela sai sozinha. */
    private static final long TIMEOUT_MS = 2 * 60_000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean answered;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(28), dp(28), dp(28), dp(28));

        JSONObject cover;
        try {
            cover = new JSONObject(getIntent().getStringExtra("cover"));
        } catch (JSONException | NullPointerException broken) {
            finishAndRemoveTask();
            return;
        }
        String phase = cover.optString("phase");
        boolean hard = cover.optBoolean("hard");
        String hero = getIntent().getStringExtra("hero");
        if (hero != null) page.addView(new HeroFace(this, HeroClip.valueOf(hero)), heroLayout());
        page.addView(text(heading(phase), 16, "#BBA98A"));
        page.addView(text(cover.optString("message"), 26, "#F5E6C4"));
        page.addView(button("Voltar para a tarefa", "back", null, true));
        if (hard) {
            addPasses(page, cover);
            addEmergency(page, phase);
        } else {
            page.addView(button("5 minutos e volto", "snooze", null, false));
            page.addView(button(phase.startsWith("escalation") || phase.equals(GuardianRules.PROTECTED) ? "Deixar passar por 15 min" : "Deixar passar", "pass", null, false));
        }
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(Color.parseColor("#26170E"));
        scroll.addView(page);
        setContentView(scroll);
        handler.postDelayed(() -> answer("dismiss", null), TIMEOUT_MS);
    }

    private LinearLayout.LayoutParams heroLayout() {
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(-2, -2);
        layout.bottomMargin = dp(16);
        return layout;
    }

    private static String heading(String phase) {
        if (phase.equals(GuardianRules.LOCK)) return "Esta fonte está trancada";
        if (phase.equals(GuardianRules.CONTRACT)) return "Você fez um contrato de foco";
        if (phase.equals(GuardianRules.ESCALATION_HARD)) return "Reincidência de hoje. Sua intenção era:";
        return "Antes de continuar";
    }

    private void addPasses(LinearLayout page, JSONObject cover) {
        if (!GuardianRules.LOCK.equals(cover.optString("phase"))) return;
        if (!cover.isNull("heldBy")) {
            page.addView(text("O passe fica guardado enquanto há foco ou contrato.", 14, "#BBA98A"));
            return;
        }
        JSONArray passes = cover.optJSONArray("passes");
        for (int i = 0; passes != null && i < passes.length(); i++) {
            JSONObject pass = passes.optJSONObject(i);
            String label = "Usar " + pass.optString("name") + " (" + pass.optLong("minutes") + " min)";
            page.addView(button(label, "use-pass", pass.optString("id"), false));
        }
        if (!cover.isNull("freeRewardId")) {
            page.addView(button("Passe grátis de hoje", "free-pass", cover.optString("freeRewardId"), false));
        }
    }

    private void addEmergency(LinearLayout page, String phase) {
        EditText reason = new EditText(this);
        reason.setHint("Emergência? Se quiser, conte o motivo");
        reason.setTextColor(Color.parseColor("#F5E6C4"));
        reason.setHintTextColor(Color.parseColor("#8C7B5E"));
        reason.setSingleLine(true);
        reason.setPadding(0, dp(24), 0, dp(8));
        page.addView(reason, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, -2));
        String label = phase.equals(GuardianRules.CONTRACT)
            ? "Emergência: encerrar o contrato"
            : phase.equals(GuardianRules.LOCK)
                ? "Emergência: abrir as fontes até o fim do dia"
                : "Emergência: liberar a escalada até amanhã";
        Button button = button(label, "emergency", null, false);
        button.setOnClickListener((view) -> answer("emergency", reason.getText().toString()));
        page.addView(button);
    }

    /** Saiu da frente sem escolher (gesto de voltar, tela apagada, outro app). */
    @Override
    protected void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) answer("dismiss", null);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private void answer(String choice, String value) {
        if (answered) return;
        answered = true;
        startService(
            new Intent(this, GuardianService.class)
                .setAction(GuardianService.CHOICE)
                .putExtra("choice", choice)
                .putExtra("value", value)
        );
        if (choice.equals("back")) back();
        finishAndRemoveTask();
    }

    /** Para o app. Vindo de um site, abre o app numa aba nova: senão o Chrome voltaria na aba coberta. */
    private void back() {
        String server = ServerAddressPlugin.savedHost(this);
        if (getIntent().getBooleanExtra("site", false) && server != null) {
            GuardianBrowser.host = null;
            Intent tab = new Intent(Intent.ACTION_VIEW, Uri.parse("https://" + server + "/"))
                .setPackage(GuardianBrowser.PACKAGE)
                .putExtra(Browser.EXTRA_APPLICATION_ID, getPackageName() + ".guardiao")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                startActivity(tab);
                return;
            } catch (ActivityNotFoundException withoutChrome) {
                // segue para o app
            }
        }
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private TextView text(String value, int size, String color) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(Color.parseColor(color));
        view.setGravity(Gravity.CENTER);
        view.setPadding(0, 0, 0, dp(24));
        return view;
    }

    private Button button(String label, String choice, String value, boolean main) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextColor(Color.parseColor("#F5E6C4"));
        GradientDrawable back = new GradientDrawable();
        back.setCornerRadius(dp(10));
        back.setColor(main ? Color.parseColor("#882416") : Color.TRANSPARENT);
        back.setStroke(dp(1), Color.parseColor(main ? "#882416" : "#7A6A50"));
        button.setBackground(back);
        button.setOnClickListener((view) -> answer(choice, value));
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        layout.topMargin = dp(12);
        button.setLayoutParams(layout);
        return button;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
