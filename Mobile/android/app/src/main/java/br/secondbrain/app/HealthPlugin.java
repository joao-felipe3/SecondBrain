package br.secondbrain.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import androidx.annotation.RequiresApi;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;

/**
 * Sono e passos do Health Connect (ADR-049), lidos só com o app aberto e só se a pessoa ligou. O pedido usa o Health
 * Connect do próprio Android, que existe do 14 em diante.
 */
@CapacitorPlugin(
    name = "Health",
    permissions = @Permission(
        alias = "health",
        strings = { "android.permission.health.READ_SLEEP", "android.permission.health.READ_STEPS" }
    )
)
public class HealthPlugin extends Plugin {

    private static boolean available() {
        return Build.VERSION.SDK_INT >= 34;
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("health", Context.MODE_PRIVATE);
    }

    private boolean granted(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), "android.permission.health." + permission)
            == PackageManager.PERMISSION_GRANTED;
    }

    private JSObject state() {
        boolean on = available() && prefs().getBoolean("on", false) && (granted("READ_SLEEP") || granted("READ_STEPS"));
        return new JSObject().put("available", available()).put("on", on);
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void enable(PluginCall call) {
        if (!available()) {
            call.resolve(state());
            return;
        }
        prefs().edit().putBoolean("on", true).apply();
        if (getPermissionState("health") == PermissionState.GRANTED) call.resolve(state());
        else requestPermissionForAlias("health", call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void disable(PluginCall call) {
        prefs().edit().putBoolean("on", false).apply();
        call.resolve(state());
    }

    /** `{sleep: {minutes, endedAt} | null, steps: number | null}` de hoje. */
    @PluginMethod
    public void read(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34 && state().optBoolean("on")) readToday(call);
        else call.resolve(new JSObject().put("sleep", null).put("steps", null));
    }

    @RequiresApi(34)
    private void readToday(PluginCall call) {
        HealthConnectManager manager = getContext().getSystemService(HealthConnectManager.class);
        Executor executor = ContextCompat.getMainExecutor(getContext());
        Instant now = Instant.now();
        Instant today = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant();
        JSObject result = new JSObject().put("sleep", null).put("steps", null);

        // a noite começa na véspera
        ReadRecordsRequestUsingFilters<SleepSessionRecord> nights =
            new ReadRecordsRequestUsingFilters.Builder<>(SleepSessionRecord.class)
                .setTimeRangeFilter(range(today.minusSeconds(12 * 3600), now))
                .build();
        AggregateRecordsRequest<Long> steps = new AggregateRecordsRequest.Builder<Long>(range(today, now))
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL)
            .build();

        // um dado que falha (ou sem permissão) não esconde o outro
        Runnable countSteps = () ->
            manager.aggregate(steps, executor, new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                @Override
                public void onResult(AggregateRecordsResponse<Long> response) {
                    result.put("steps", response.get(StepsRecord.STEPS_COUNT_TOTAL));
                    call.resolve(result);
                }

                @Override
                public void onError(HealthConnectException error) {
                    call.resolve(result);
                }
            });

        manager.readRecords(nights, executor, new OutcomeReceiver<ReadRecordsResponse<SleepSessionRecord>, HealthConnectException>() {
            @Override
            public void onResult(ReadRecordsResponse<SleepSessionRecord> response) {
                result.put("sleep", sleepOf(response.getRecords(), today));
                countSteps.run();
            }

            @Override
            public void onError(HealthConnectException error) {
                countSteps.run();
            }
        });
    }

    @RequiresApi(34)
    private static TimeInstantRangeFilter range(Instant from, Instant to) {
        return new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build();
    }

    /** As noites que terminaram hoje, ou `null`. */
    @RequiresApi(34)
    private static JSObject sleepOf(List<SleepSessionRecord> records, Instant today) {
        List<long[]> sessions = new ArrayList<>();
        List<long[]> awake = new ArrayList<>();
        Instant ended = null;
        for (SleepSessionRecord record : records) {
            if (record.getEndTime().isBefore(today)) continue;
            sessions.add(new long[] { record.getStartTime().toEpochMilli(), record.getEndTime().toEpochMilli() });
            if (ended == null || record.getEndTime().isAfter(ended)) ended = record.getEndTime();
            for (SleepSessionRecord.Stage stage : record.getStages()) {
                int type = stage.getType();
                if (
                    type == SleepSessionRecord.StageType.STAGE_TYPE_AWAKE ||
                    type == SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_IN_BED ||
                    type == SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_OUT_OF_BED
                ) {
                    awake.add(new long[] { stage.getStartTime().toEpochMilli(), stage.getEndTime().toEpochMilli() });
                }
            }
        }
        long minutes = HealthRules.asleepMinutes(sessions, awake);
        return minutes == 0 ? null : new JSObject().put("minutes", minutes).put("endedAt", ended.toString());
    }
}
