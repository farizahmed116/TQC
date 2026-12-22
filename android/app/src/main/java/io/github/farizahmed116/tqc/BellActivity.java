package io.github.farizahmed116.tqc;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

// Opened by the app page with tqcbell://set?d=... Nothing is set until the person agrees.
public class BellActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Uri link = getIntent().getData();
        String raw = link == null ? null : link.getQueryParameter("d");
        if (raw == null) { finish(); return; }
        StringBuilder data = new StringBuilder();
        StringBuilder shown = new StringBuilder();
        int count = 0;
        for (String line : raw.split("\n")) {
            if (count == Bell.MAX || !line.matches("([01]\\d|2[0-3]):[0-5]\\d\\|.*")) continue;
            String clean = line.length() > 80 ? line.substring(0, 80) : line;
            data.append(clean).append('\n');
            shown.append(clean.substring(0, 5)).append("  ").append(clean.substring(6)).append('\n');
            count++;
        }
        final String save = data.toString().trim();
        new AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
            .setTitle(count == 0 ? "گھنٹی بند کریں؟" : "ہر روز ان اوقات پر گھنٹی لگائیں؟")
            .setMessage(shown.toString().trim())
            .setPositiveButton("ٹھیک ہے", (d, w) -> {
                Bell.save(this, save);
                Toast.makeText(this, save.isEmpty() ? "گھنٹی بند ہو گئی" : "گھنٹی لگ گئی", Toast.LENGTH_LONG).show();
                if (!save.isEmpty() && Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1);
                else finish();
            })
            .setNegativeButton("واپس", (d, w) -> finish())
            .setOnCancelListener(d -> finish())
            .show();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (results.length > 0 && results[0] != PackageManager.PERMISSION_GRANTED)
            Toast.makeText(this, "نوٹیفکیشن کی اجازت کے بغیر گھنٹی نہیں بجے گی", Toast.LENGTH_LONG).show();
        finish();
    }
}
