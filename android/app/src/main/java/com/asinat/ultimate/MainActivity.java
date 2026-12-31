package com.asinat.ultimate;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.content.SharedPreferences;

public class MainActivity extends Activity {
    private WebView web;
    private LinearLayout home;
    private EditText url;
    private SharedPreferences prefs;
    private String base = "";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(5894 | 1024 | 512);
        prefs = getSharedPreferences("asinat", MODE_PRIVATE);
        base = prefs.getString("server", "");
        showHome();
    }

    private void showHome() {
        home = new LinearLayout(this); home.setOrientation(LinearLayout.VERTICAL);
        home.setGravity(Gravity.CENTER); home.setPadding(36, 28, 36, 28); home.setBackgroundColor(Color.rgb(17,35,28));
        TextView title = new TextView(this); title.setText("ASINAT ULTIMATE\nأسينات العسكرية"); title.setTextColor(Color.WHITE); title.setTextSize(28); title.setGravity(Gravity.CENTER); home.addView(title);
        TextView hint = new TextView(this); hint.setText("أدخل رابط الخادم المنشور على الإنترنت مرة واحدة"); hint.setTextColor(Color.LTGRAY); hint.setTextSize(16); hint.setGravity(Gravity.CENTER); home.addView(hint);
        url = new EditText(this); url.setSingleLine(true); url.setTextColor(Color.WHITE); url.setHintTextColor(Color.LTGRAY); url.setHint("https://your-server.onrender.com"); url.setText(base); home.addView(url);
        Button play = new Button(this); play.setText("دخول اللعبة"); home.addView(play);
        play.setOnClickListener(v -> { String s=url.getText().toString().trim(); if (!s.startsWith("https://")) { url.setError("يجب استخدام رابط HTTPS آمن"); return; } base=s.replaceAll("/+$", ""); prefs.edit().putString("server",base).apply(); open(base+"/battle3d"); });
        Button learn = new Button(this); learn.setText("التطبيق التعليمي"); home.addView(learn);
        learn.setOnClickListener(v -> { String s=url.getText().toString().trim(); if (!s.startsWith("https://")) { url.setError("أدخل رابط الخادم أولاً"); return; } base=s.replaceAll("/+$", ""); prefs.edit().putString("server",base).apply(); open(base+"/"); });
        setContentView(home);
    }

    private void open(String target) {
        web = new WebView(this); web.setBackgroundColor(Color.BLACK);
        web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient());
        setContentView(web); web.loadUrl(target);
    }

    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else showHome(); }
}
