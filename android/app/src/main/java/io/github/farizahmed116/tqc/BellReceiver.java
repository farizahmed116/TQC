package io.github.farizahmed116.tqc;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

// Rings at class time, and sets the alarms again after a restart or an app update.
public class BellReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if ("ring".equals(intent.getAction())) ring(c, intent.getIntExtra("index", -1));
        Bell.schedule(c);
    }

    private void ring(Context c, int index) {
        String[] lines = Bell.lines(c);
        if (index < 0 || index >= lines.length || lines[index].length() < 6) return;
        NotificationManager manager = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Uri sound = Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.tutu);
        Notification.Builder note;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel("bell", "کلاس کی گھنٹی", NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
            note = new Notification.Builder(c, "bell");
        } else {
            note = new Notification.Builder(c).setSound(sound).setPriority(Notification.PRIORITY_HIGH).setVibrate(new long[] { 0, 200, 150, 200 });
        }
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        note.setSmallIcon(R.drawable.ic_bell)
            .setContentTitle("کلاس کا وقت ہو گیا")
            .setContentText(lines[index].substring(6))
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true);
        manager.notify(index, note.build());
    }
}
