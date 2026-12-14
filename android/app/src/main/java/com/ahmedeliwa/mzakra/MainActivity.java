package com.ahmedeliwa.mzakra;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int MIC_REQUEST = 4711;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MzakraShellPlugin.class);
        super.onCreate(savedInstanceState);

        // The summary's recorder is getUserMedia inside the WebView: it needs the app to hold
        // RECORD_AUDIO, and the WebView only gets the mic once Android has granted it.
        askMic();

        // Android 13+ routes back through OnBackInvokedCallback (default for targetSdk 35+).
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
    }

    private void askMic() {
        try {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this,
                        new String[]{Manifest.permission.RECORD_AUDIO}, MIC_REQUEST);
            }
        } catch (Exception ignored) {
        }
    }

    /** Android < 13 path; on 13+ the callback registered in onCreate runs instead. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    /**
     * Back belongs to the app first: it closes the open sheet, leaves the drawing layer, or
     * returns from a lesson to the lesson list. At the list the page asks "تخرج من مذاكرة؟"
     * and only the answer leaves; Android only gets the press when the page is not there.
     */
    private void handleBack() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            exitApp();
            return;
        }
        try {
            getBridge().getWebView().evaluateJavascript(
                    "(function(){try{"
                            + "if(typeof window.__mzakraBack==='function')return window.__mzakraBack()?'1':'0';"
                            + "return '0'"
                            + "}catch(e){return '0'}})()",
                    new ValueCallback<String>() {
                        @Override
                        public void onReceiveValue(String value) {
                            if (!"\"1\"".equals(value)) exitApp();
                        }
                    });
        } catch (Exception e) {
            exitApp();
        }
    }

    @SuppressWarnings("deprecation")
    private void exitApp() {
        super.onBackPressed();
    }
}
