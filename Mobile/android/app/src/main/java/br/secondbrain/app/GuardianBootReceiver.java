package br.secondbrain.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Volta a ligar o Guardião quando o celular reinicia ou o app é atualizado. */
public class GuardianBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            GuardianPlugin.startIfOn(context);
        }
    }
}
