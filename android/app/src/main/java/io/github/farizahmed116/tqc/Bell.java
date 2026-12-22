package io.github.farizahmed116.tqc;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.util.Calendar;

// Class alarms: one line per class, "HH:MM|name", repeating every day.
final class Bell {
    static final int MAX = 30;

    static String[] lines(Context c) {
        String data = c.getSharedPreferences("bell", Context.MODE_PRIVATE).getString("data", "");
        return data.isEmpty() ? new String[0] : data.split("\n");
    }

    static void save(Context c, String data) {
        c.getSharedPreferences("bell", Context.MODE_PRIVATE).edit().putString("data", data).apply();
        schedule(c);
    }

    static void schedule(Context c) {
        AlarmManager alarms = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        String[] lines = lines(c);
        for (int i = 0; i < MAX; i++) {
            Intent intent = new Intent(c, BellReceiver.class).setAction("ring").putExtra("index", i);
            PendingIntent ring = PendingIntent.getBroadcast(c, i, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            alarms.cancel(ring);
            if (i >= lines.length || !lines[i].matches("([01]\\d|2[0-3]):[0-5]\\d\\|.*")) continue;
            Calendar at = Calendar.getInstance();
            at.set(Calendar.HOUR_OF_DAY, Integer.parseInt(lines[i].substring(0, 2)));
            at.set(Calendar.MINUTE, Integer.parseInt(lines[i].substring(3, 5)));
            at.set(Calendar.SECOND, 0);
            at.set(Calendar.MILLISECOND, 0);
            if (at.getTimeInMillis() <= System.currentTimeMillis()) at.add(Calendar.DAY_OF_MONTH, 1);
            if (Build.VERSION.SDK_INT >= 31 && !alarms.canScheduleExactAlarms())
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), ring);
            else if (Build.VERSION.SDK_INT >= 23)
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), ring);
            else
                alarms.setExact(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), ring);
        }
    }
}
