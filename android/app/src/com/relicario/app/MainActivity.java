package com.relicario.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Vibrator;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * relicario escáner (1.1): la app del móvil solo hace fotos a carátulas y se las manda al PC (relicario), que las
 * reconoce y abre la ficha. La interfaz está en assets/www (android/escaner/) y se sirve desde
 * https://appassets.androidplatform.net/ (así la cámara funciona: es un origen seguro).
 * Como la página es https y el PC habla http en la red de casa, las peticiones al PC las hace Java (pc()).
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST + "/";
    static final int ASK_CAMERA = 7;

    WebView web;
    Handler ui = new Handler(Looper.getMainLooper());
    PermissionRequest pendingCam = null;
    final ExecutorService net = Executors.newFixedThreadPool(4);

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        w.setStatusBarColor(Color.parseColor("#0b0c12"));
        w.setNavigationBarColor(Color.parseColor("#0b0c12"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b0c12"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " RelicarioEscaner/" + versionName());
        web.addJavascriptInterface(new Bridge(), "RelicarioAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                ui.post(new Runnable() { public void run() {
                    boolean wantsCam = false;
                    for (String r : req.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCam = true;
                    if (!wantsCam || !HOST.equals(req.getOrigin().getHost())) { req.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        req.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
                    } else {
                        pendingCam = req;
                        requestPermissions(new String[] { Manifest.permission.CAMERA }, ASK_CAMERA);
                    }
                } });
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code != ASK_CAMERA || pendingCam == null) return;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) pendingCam.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        else pendingCam.deny();
        pendingCam = null;
    }

    String versionName() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    @Override
    protected void onDestroy() {
        net.shutdownNow();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.__back?String(__back()):'false'", new ValueCallback<String>() {
            public void onReceiveValue(String v) { if (v == null || !v.contains("true")) finish(); }
        });
    }

    void js(final String code) {
        ui.post(new Runnable() { public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    // ---------- Puente con la página ----------
    class Bridge {
        @JavascriptInterface public String deviceName() {
            String m = Build.MODEL == null ? "" : Build.MODEL, b = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
            if (m.toLowerCase(Locale.ROOT).startsWith(b.toLowerCase(Locale.ROOT))) return m;
            return (b.isEmpty() ? "" : Character.toUpperCase(b.charAt(0)) + b.substring(1) + " ") + m;
        }

        @JavascriptInterface public void vibrate(int ms) {
            try { Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE); if (v != null) v.vibrate(Math.min(200, Math.max(5, ms))); } catch (Exception ignored) { }
        }

        /** Petición HTTP al PC (solo direcciones de la red de casa). Responde con window.__pcDone(id, estado, texto). */
        @JavascriptInterface public void pc(final String id, final String method, final String url, final String headersJson, final String bodyB64, final int timeoutMs) {
            net.execute(new Runnable() { public void run() {
                int status = 0; String text = "";
                HttpURLConnection c = null;
                try {
                    URL u = new URL(url);
                    if (!"http".equals(u.getProtocol()) || !isLocal(u.getHost())) throw new IOException("solo red de casa");
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(Math.min(6000, timeoutMs));
                    c.setReadTimeout(timeoutMs);
                    c.setRequestMethod("POST".equals(method) ? "POST" : "GET");
                    JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson);
                    for (Iterator<String> it = h.keys(); it.hasNext(); ) { String k = it.next(); c.setRequestProperty(k, h.getString(k)); }
                    if ("POST".equals(method)) {
                        byte[] body = bodyB64 == null || bodyB64.isEmpty() ? new byte[0] : Base64.decode(bodyB64, Base64.DEFAULT);
                        c.setDoOutput(true);
                        c.setFixedLengthStreamingMode(body.length);
                        OutputStream o = c.getOutputStream(); o.write(body); o.close();
                    }
                    status = c.getResponseCode();
                    InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    text = in == null ? "" : readAll(in);
                } catch (Exception e) {
                    status = 0; text = "";
                } finally { if (c != null) c.disconnect(); }
                js("window.__pcDone&&__pcDone(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(text) + ")");
            } });
        }

        /** Busca relicario en el wifi: prueba http://x.x.x.1-254:puerto/relicario. Responde con window.__lanDone([...]). */
        @JavascriptInterface public void scanLan(final int port, final int ports) {
            new Thread(new Runnable() { public void run() {
                final List<JSONObject> found = Collections.synchronizedList(new ArrayList<JSONObject>());
                List<String> bases = new ArrayList<>();
                try {
                    for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                        if (!ni.isUp() || ni.isLoopback()) continue;
                        for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                            if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                            String ip = a.getHostAddress(), base = ip.substring(0, ip.lastIndexOf('.') + 1);
                            if (!bases.contains(base)) bases.add(base);
                        }
                    }
                } catch (Exception ignored) { }
                ExecutorService pool = Executors.newFixedThreadPool(48);
                final CountDownLatch done = new CountDownLatch(bases.size() * 254 * Math.max(1, ports));
                for (String base : bases) for (int i = 1; i <= 254; i++) for (int p = 0; p < Math.max(1, ports); p++) {
                    final String host = base + i + ":" + (port + p);
                    pool.execute(new Runnable() { public void run() {
                        HttpURLConnection c = null;
                        try {
                            c = (HttpURLConnection) new URL("http://" + host + "/relicario").openConnection();
                            c.setConnectTimeout(700); c.setReadTimeout(1200);
                            if (c.getResponseCode() == 200) {
                                JSONObject j = new JSONObject(readAll(c.getInputStream()));
                                if ("relicario".equals(j.optString("app"))) { JSONObject o = new JSONObject(); o.put("host", host); o.put("pc", j.optString("pc", host)); found.add(o); }
                            }
                        } catch (Exception ignored) {
                        } finally { if (c != null) c.disconnect(); done.countDown(); }
                    } });
                }
                try { done.await(15, TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
                pool.shutdownNow();
                JSONArray arr = new JSONArray();
                synchronized (found) { for (JSONObject o : found) arr.put(o); }
                js("window.__lanDone&&__lanDone(" + arr.toString() + ")");
            } }).start();
        }
    }

    static boolean isLocal(String host) {
        try {
            InetAddress a = InetAddress.getByName(host);
            return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress();
        } catch (Exception e) { return false; }
    }

    static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384]; int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toString("UTF-8");
    }

    // ---------- La interfaz (assets/www) ----------
    class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            try {
                InputStream in = getAssets().open("www" + Uri.decode(p));
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", "no-cache");
                return new WebResourceResponse(mime(p), null, 200, "OK", h, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", null, 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
            }
        }

        // (API 24+; sin @Override porque se compila contra la API 23)
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            return !HOST.equals(req.getUrl().getHost());
        }
    }

    static String mime(String p) {
        String l = p.toLowerCase(Locale.ROOT);
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js")) return "text/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }
}
