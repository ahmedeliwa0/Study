package com.ahmedeliwa.mzakra;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The two things the study app needs from Android that a WebView does not give it:
 * closing the app for real after he confirms, and reading the installed build number.
 */
@CapacitorPlugin(name = "MzakraShell")
public class MzakraShellPlugin extends Plugin {

    @PluginMethod
    public void exit(PluginCall call) {
        final Activity activity = getActivity();
        JSObject result = new JSObject();
        result.put("closed", true);
        call.resolve(result);
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            try {
                activity.finishAndRemoveTask();
            } catch (Exception e) {
                activity.finish();
            }
        });
    }

    @PluginMethod
    public void appInfo(PluginCall call) {
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            PackageInfo info = pm.getPackageInfo(context.getPackageName(), 0);
            JSObject out = new JSObject();
            out.put("versionName", info.versionName == null ? "" : info.versionName);
            out.put("versionCode", Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? info.getLongVersionCode() : (long) info.versionCode);
            out.put("packageName", context.getPackageName());
            call.resolve(out);
        } catch (Exception e) {
            call.reject("appInfo failed: " + e.getMessage());
        }
    }
}
