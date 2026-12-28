package br.secondbrain.app;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.util.List;

/**
 * Qual site está na aba do Chrome, para o Guardião cobrir também os sites (ADR-045). O Android só entrega a esta
 * classe os eventos do Chrome (`guardian_browser.xml`), e dela sai só o domínio, que fica na memória.
 */
public class GuardianBrowser extends AccessibilityService {

    static final String PACKAGE = "com.android.chrome";

    /** O domínio da aba na frente, ou `null`. */
    static volatile String host;

    static boolean enabled(Context context) {
        String on = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        String mine = new ComponentName(context, GuardianBrowser.class).flattenToString();
        return on != null && java.util.Arrays.asList(on.split(":")).contains(mine);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null || !PACKAGE.contentEquals(String.valueOf(root.getPackageName()))) return;
        List<AccessibilityNodeInfo> bars = root.findAccessibilityNodeInfosByViewId(PACKAGE + ":id/url_bar");
        // com a barra escondida pela rolagem, vale o último endereço; enquanto a pessoa digita, também
        if (bars.isEmpty() || bars.get(0).isFocused()) return;
        CharSequence text = bars.get(0).getText();
        host = GuardianRules.hostOf(text == null ? null : text.toString());
    }

    @Override
    public void onInterrupt() {
        host = null;
    }

    @Override
    public void onDestroy() {
        host = null;
        super.onDestroy();
    }
}
