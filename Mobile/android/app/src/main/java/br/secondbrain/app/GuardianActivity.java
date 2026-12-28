package br.secondbrain.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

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
        page.setBackgroundColor(Color.parseColor("#26170E"));
        page.setPadding(dp(28), dp(28), dp(28), dp(28));

        page.addView(text("Antes de continuar", 16, "#BBA98A"));
        page.addView(text(getIntent().getStringExtra("message"), 26, "#F5E6C4"));
        page.addView(button("Voltar para a tarefa", "back", true));
        page.addView(button("5 minutos e volto", "snooze", false));
        page.addView(button("Deixar passar", "pass", false));
        setContentView(page);
        handler.postDelayed(() -> answer("dismiss"), TIMEOUT_MS);
    }

    /** Saiu da frente sem escolher (gesto de voltar, tela apagada, outro app). */
    @Override
    protected void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) answer("dismiss");
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private void answer(String choice) {
        if (answered) return;
        answered = true;
        startService(new Intent(this, GuardianService.class).setAction(GuardianService.CHOICE).putExtra("choice", choice));
        if (choice.equals("back")) {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        finishAndRemoveTask();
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

    private Button button(String label, String choice, boolean main) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextColor(Color.parseColor("#F5E6C4"));
        GradientDrawable back = new GradientDrawable();
        back.setCornerRadius(dp(10));
        back.setColor(main ? Color.parseColor("#882416") : Color.TRANSPARENT);
        back.setStroke(dp(1), Color.parseColor(main ? "#882416" : "#7A6A50"));
        button.setBackground(back);
        button.setOnClickListener((view) -> answer(choice));
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        layout.topMargin = dp(12);
        button.setLayoutParams(layout);
        return button;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
