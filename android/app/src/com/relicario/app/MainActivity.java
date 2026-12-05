package com.relicario.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.graphics.Color;
import android.hardware.input.InputManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;

/**
 * relicario para Android: una ventana con la misma interfaz que en el PC (assets/www, copiada de renderer/).
 * Sirve la interfaz desde https://appassets.androidplatform.net/, guarda en caché el arte que se baja de su
 * origen (/art?u=…), deja oír la música de una carpeta del móvil (/media?u=…) y traduce el mando a acciones.
 */
public class MainActivity extends Activity implements InputManager.InputDeviceListener {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST + "/";
    static final int PICK_FOLDER = 41;

    WebView web;
    Handler ui = new Handler(Looper.getMainLooper());
    boolean fullscreen = true;
    String pendingPick = null;
    File artDir;
    final Semaphore artSlots = new Semaphore(8);
    final Map<String, Object> artLocks = new ConcurrentHashMap<>();
    final Map<String, Long> artFailed = new ConcurrentHashMap<>(); // fallos recientes: se reintenta pasado un minuto
    static final long ART_MAX = 25L * 1024 * 1024, ART_CACHE_MAX = 2000L * 1024 * 1024;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        artDir = new File(getFilesDir(), "arte");
        artDir.mkdirs();
        new Thread(new Runnable() { public void run() { trimArt(); } }).start();
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        w.setStatusBarColor(Color.BLACK);
        w.setNavigationBarColor(Color.BLACK);
        try { // dibujar también junto a la cámara (API 28+), sin depender de la versión con la que se compila
            WindowManager.LayoutParams lp = w.getAttributes();
            WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(lp, 1);
            w.setAttributes(lp);
        } catch (Throwable ignored) { }

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " Relicario/" + versionName());
        web.addJavascriptInterface(new Bridge(), "RelicarioAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient());
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        setContentView(web);
        applyFullscreen();
        web.loadUrl(ORIGIN + "index.html");
        web.requestFocus();
        InputManager im = (InputManager) getSystemService(Context.INPUT_SERVICE);
        im.registerInputDeviceListener(this, ui);
    }

    String versionName() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    // ---------- Pantalla completa ----------
    @SuppressWarnings("deprecation")
    void applyFullscreen() {
        View d = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE;
        if (fullscreen) flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        d.setSystemUiVisibility(flags);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyFullscreen();
    }

    @Override
    protected void onPause() { super.onPause(); js("window.Music&&Music.duck(true);window.Ambient&&Ambient.duck(true)"); }

    @Override
    protected void onResume() { super.onResume(); js("window.Music&&Music.duck(false);window.Ambient&&Ambient.duck(false)"); }

    @Override
    protected void onDestroy() {
        ((InputManager) getSystemService(Context.INPUT_SERVICE)).unregisterInputDeviceListener(this);
        super.onDestroy();
    }

    void js(final String code) {
        ui.post(new Runnable() { public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    static String q(String s) { return JSONObject.quote(s == null ? "" : s); }

    // ---------- Puente con la interfaz (shim.js) ----------
    class Bridge {
        @JavascriptInterface public void quit() { ui.post(new Runnable() { public void run() { finishAndRemoveTask(); } }); }

        @JavascriptInterface public void toast(final String t) {
            ui.post(new Runnable() { public void run() { Toast.makeText(MainActivity.this, t, Toast.LENGTH_LONG).show(); } });
        }

        @JavascriptInterface public void openExternal(final String url) {
            ui.post(new Runnable() { public void run() {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "No hay ninguna app para abrir este enlace", Toast.LENGTH_SHORT).show(); }
            } });
        }

        @JavascriptInterface public void setFullscreen(final boolean on) {
            ui.post(new Runnable() { public void run() { fullscreen = on; applyFullscreen(); } });
        }

        @JavascriptInterface public boolean toggleFullscreen() {
            final boolean on = !fullscreen;
            setFullscreen(on);
            return on;
        }

        @JavascriptInterface public boolean hasGamepad() { return gamepadConnected(); }

        @JavascriptInterface public void pickFolder(final String cb) {
            ui.post(new Runnable() { public void run() {
                pendingPick = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, PICK_FOLDER); }
                catch (Exception e) { pendingPick = null; js("__relCb(" + q(cb) + ",'')"); }
            } });
        }

        // Canciones de una carpeta elegida (y sus subcarpetas, hasta 4 niveles): [{title, uri}]
        @JavascriptInterface public String listAudio(String tree) {
            JSONArray out = new JSONArray();
            try {
                Uri t = Uri.parse(tree);
                String root = DocumentsContract.getTreeDocumentId(t);
                walk(t, root, 0, out);
            } catch (Exception e) { /* carpeta sin permiso o que ya no existe */ }
            return out.toString();
        }
    }

    static final Set<String> AUDIO = new HashSet<>(java.util.Arrays.asList("mp3", "ogg", "oga", "opus", "m4a", "aac", "flac", "wav", "webm"));

    void walk(Uri tree, String docId, int depth, JSONArray out) throws Exception {
        if (depth > 4 || out.length() >= 3000) return;
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        List<String[]> list = new ArrayList<>();
        Cursor c = getContentResolver().query(kids, new String[] {
                DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE }, null, null, null);
        if (c == null) return;
        try { while (c.moveToNext()) list.add(new String[] { c.getString(0), c.getString(1), c.getString(2) }); } finally { c.close(); }
        java.util.Collections.sort(list, new java.util.Comparator<String[]>() {
            public int compare(String[] a, String[] b) { return String.valueOf(a[1]).compareToIgnoreCase(String.valueOf(b[1])); }
        });
        for (String[] k : list) {
            if (out.length() >= 3000) return;
            if (DocumentsContract.Document.MIME_TYPE_DIR.equals(k[2])) { walk(tree, k[0], depth + 1, out); continue; }
            String name = k[1] == null ? "" : k[1];
            int dot = name.lastIndexOf('.');
            String ext = dot > 0 ? name.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
            if (!AUDIO.contains(ext) && (k[2] == null || !k[2].startsWith("audio/"))) continue;
            JSONObject o = new JSONObject();
            o.put("title", dot > 0 ? name.substring(0, dot) : name);
            o.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, k[0]).toString());
            out.put(o);
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != PICK_FOLDER || pendingPick == null) return;
        String cb = pendingPick; pendingPick = null;
        String uri = "";
        if (res == RESULT_OK && data != null && data.getData() != null) {
            Uri u = data.getData();
            try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) { }
            uri = u.toString();
        }
        js("__relCb(" + q(cb) + "," + q(uri) + ")");
    }

    // ---------- Botón «atrás» del móvil: es el B de la interfaz ----------
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { js("window.__relPad&&__relPad.back()"); }

    // ---------- Mando ----------
    static final Map<Integer, String> PAD = new HashMap<>();
    static {
        PAD.put(KeyEvent.KEYCODE_BUTTON_A, "accept"); PAD.put(KeyEvent.KEYCODE_BUTTON_B, "back");
        PAD.put(KeyEvent.KEYCODE_BUTTON_X, "mark"); PAD.put(KeyEvent.KEYCODE_BUTTON_Y, "music");
        PAD.put(KeyEvent.KEYCODE_BUTTON_L1, "prev"); PAD.put(KeyEvent.KEYCODE_BUTTON_R1, "next");
        PAD.put(KeyEvent.KEYCODE_BUTTON_L2, "pagePrev"); PAD.put(KeyEvent.KEYCODE_BUTTON_R2, "pageNext");
        PAD.put(KeyEvent.KEYCODE_BUTTON_START, "menu"); PAD.put(KeyEvent.KEYCODE_BUTTON_SELECT, "menu");
        PAD.put(KeyEvent.KEYCODE_BUTTON_MODE, "menu");
        PAD.put(KeyEvent.KEYCODE_DPAD_UP, "up"); PAD.put(KeyEvent.KEYCODE_DPAD_DOWN, "down");
        PAD.put(KeyEvent.KEYCODE_DPAD_LEFT, "left"); PAD.put(KeyEvent.KEYCODE_DPAD_RIGHT, "right");
        PAD.put(KeyEvent.KEYCODE_DPAD_CENTER, "accept"); PAD.put(KeyEvent.KEYCODE_BACK, "back");
    }
    static final Set<String> REPEATABLE = new HashSet<>(java.util.Arrays.asList("up", "down", "left", "right", "prev", "next", "pagePrev", "pageNext"));
    final Map<String, Long> lastEmit = new HashMap<>();

    static boolean fromPad(int source) {
        return (source & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (source & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
    }

    void emit(String a) {
        long now = System.currentTimeMillis();
        Long last = lastEmit.get(a);
        if (last != null && now - last < 60) return; // el mismo botón llegando por dos caminos (tecla y eje)
        lastEmit.put(a, now);
        js("window.__relPad&&__relPad.action('" + a + "')");
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent ev) {
        if (fromPad(ev.getSource()) && PAD.containsKey(ev.getKeyCode())) {
            if (ev.getAction() == KeyEvent.ACTION_DOWN) {
                String a = PAD.get(ev.getKeyCode());
                if (ev.getRepeatCount() == 0 || REPEATABLE.contains(a)) {
                    if (ev.getRepeatCount() > 0) lastEmit.remove(a);
                    emit(a);
                }
            }
            return true;
        }
        return super.dispatchKeyEvent(ev);
    }

    // Sticks, cruceta como «hat» y gatillos analógicos.
    final Map<String, Long> held = new HashMap<>(); // dirección -> cuándo se empezó a pulsar
    final Map<String, Long> heldLast = new HashMap<>();
    boolean lt = false, rt = false;
    float rsx = 0, rsy = 0;
    final Runnable repeater = new Runnable() {
        public void run() {
            long now = System.currentTimeMillis();
            for (String d : new ArrayList<>(held.keySet())) {
                if (now - held.get(d) > 380 && now - heldLast.get(d) > 95) { heldLast.put(d, now); lastEmit.remove(d); emit(d); }
            }
            if (!held.isEmpty()) ui.postDelayed(this, 30);
        }
    };

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent ev) {
        if (!fromPad(ev.getSource()) || ev.getAction() != MotionEvent.ACTION_MOVE) return super.dispatchGenericMotionEvent(ev);
        float x = ev.getAxisValue(MotionEvent.AXIS_X), y = ev.getAxisValue(MotionEvent.AXIS_Y);
        float hx = ev.getAxisValue(MotionEvent.AXIS_HAT_X), hy = ev.getAxisValue(MotionEvent.AXIS_HAT_Y);
        Set<String> now = new HashSet<>();
        if (x < -0.5f || hx < -0.5f) now.add("left");
        if (x > 0.5f || hx > 0.5f) now.add("right");
        if (y < -0.5f || hy < -0.5f) now.add("up");
        if (y > 0.5f || hy > 0.5f) now.add("down");
        long t = System.currentTimeMillis();
        boolean wasEmpty = held.isEmpty();
        for (String d : now) if (!held.containsKey(d)) { held.put(d, t); heldLast.put(d, t); emit(d); }
        for (String d : new ArrayList<>(held.keySet())) if (!now.contains(d)) { held.remove(d); heldLast.remove(d); }
        if (wasEmpty && !held.isEmpty()) ui.postDelayed(repeater, 30);

        float l = Math.max(ev.getAxisValue(MotionEvent.AXIS_LTRIGGER), ev.getAxisValue(MotionEvent.AXIS_BRAKE));
        float r = Math.max(ev.getAxisValue(MotionEvent.AXIS_RTRIGGER), ev.getAxisValue(MotionEvent.AXIS_GAS));
        if (l > 0.5f && !lt) emit("pagePrev");
        if (r > 0.5f && !rt) emit("pageNext");
        lt = l > 0.5f; rt = r > 0.5f;

        float sx = ev.getAxisValue(MotionEvent.AXIS_Z), sy = ev.getAxisValue(MotionEvent.AXIS_RZ);
        if (Math.abs(sx - rsx) > 0.03f || Math.abs(sy - rsy) > 0.03f || (sx == 0 && rsx != 0) || (sy == 0 && rsy != 0)) {
            rsx = sx; rsy = sy;
            js("window.__relPad&&__relPad.stick(" + sx + "," + sy + ")");
        }
        return true;
    }

    boolean gamepadConnected() {
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (d != null && !d.isVirtual() && fromPad(d.getSources())) return true;
        }
        return false;
    }
    void padChanged() {
        if (!gamepadConnected()) { held.clear(); heldLast.clear(); ui.removeCallbacks(repeater); lt = false; rt = false; }
        js("window.__relPad&&__relPad.connected(" + gamepadConnected() + ")");
    }
    @Override public void onInputDeviceAdded(int id) { padChanged(); }
    @Override public void onInputDeviceRemoved(int id) { padChanged(); }
    @Override public void onInputDeviceChanged(int id) { padChanged(); }

    // ---------- Servir la interfaz, el arte y la música ----------
    class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null ? "/" : u.getPath();
            try {
                if (p.equals("/art")) return art(u.getQueryParameter("u"));
                if (p.equals("/media")) return media(u.getQueryParameter("u"), req.getRequestHeaders());
                if (p.equals("/")) p = "/index.html";
                InputStream in = getAssets().open("www" + Uri.decode(p));
                return resp(200, mime(p), in, null);
            } catch (IOException e) {
                return resp(404, "text/plain", new ByteArrayInputStream(new byte[0]), null);
            }
        }

        // (API 24+; sin @Override porque se compila contra la API 23)
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
            return true;
        }
    }

    WebResourceResponse resp(int code, String mime, InputStream in, Map<String, String> extra) {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        if (extra != null) h.putAll(extra);
        String reason = code == 200 ? "OK" : code == 206 ? "Partial Content" : code == 404 ? "Not Found" : "Error";
        return new WebResourceResponse(mime, null, code, reason, h, in);
    }

    static String mime(String p) {
        String l = p.toLowerCase(Locale.ROOT);
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "text/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".webp")) return "image/webp";
        if (l.endsWith(".gif")) return "image/gif";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".woff")) return "font/woff";
        if (l.endsWith(".ttf")) return "font/ttf";
        if (l.endsWith(".otf")) return "font/otf";
        if (l.endsWith(".wav")) return "audio/wav";
        if (l.endsWith(".mp3")) return "audio/mpeg";
        if (l.endsWith(".ogg") || l.endsWith(".oga")) return "audio/ogg";
        if (l.endsWith(".opus")) return "audio/ogg";
        if (l.endsWith(".flac")) return "audio/flac";
        if (l.endsWith(".m4a")) return "audio/mp4";
        if (l.endsWith(".aac")) return "audio/aac";
        if (l.endsWith(".webm")) return "audio/webm";
        if (l.endsWith(".wasm")) return "application/wasm";
        return "text/plain";
    }

    static String sniff(byte[] b) {
        if (b.length > 8 && (b[0] & 0xff) == 0x89 && b[1] == 'P') return "image/png";
        if (b.length > 3 && (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8) return "image/jpeg";
        if (b.length > 3 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F') return "image/gif";
        if (b.length > 12 && b[0] == 'R' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B') return "image/webp";
        String head = new String(b, 0, Math.min(b.length, 200)).trim();
        if (head.startsWith("<?xml") || head.startsWith("<svg")) return "image/svg+xml";
        return null;
    }

    static String sha1(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes("UTF-8"));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) { return String.valueOf(s.hashCode()); }
    }

    static byte[] readAll(InputStream in, long max) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) {
            o.write(buf, 0, n);
            if (o.size() > max) { in.close(); throw new IOException("imagen demasiado grande"); }
        }
        in.close();
        return o.toByteArray();
    }

    // Arte: la primera vez se baja de su origen y se guarda; después sale del móvil (también sin conexión).
    // libretro-thumbnails tiene enlaces simbólicos que llegan como un texto corto con el nombre de la imagen buena:
    // se siguen (hasta 3 saltos) y nunca se guarda algo que no sea una imagen.
    WebResourceResponse art(String url) throws IOException {
        Map<String, String> cache = new HashMap<>();
        cache.put("Cache-Control", "max-age=31536000");
        if (url == null || !publicUrl(url)) throw new IOException("url no permitida");
        String key = sha1(url);
        File f = new File(artDir, key);
        if (!f.exists()) {
            Long failedAt = artFailed.get(key);
            if (failedAt != null && System.currentTimeMillis() - failedAt < 60000) throw new IOException("falló hace poco");
            Object lock = artLocks.get(key);
            if (lock == null) { Object n = new Object(); lock = artLocks.putIfAbsent(key, n); if (lock == null) lock = n; }
            synchronized (lock) {
                if (!f.exists()) {
                    try {
                        artSlots.acquire();
                        try { fetchArt(url, f); } finally { artSlots.release(); }
                    } catch (Exception e) { artFailed.put(key, System.currentTimeMillis()); throw new IOException(e.getMessage()); }
                }
            }
        }
        byte[] head = new byte[64];
        FileInputStream hin = new FileInputStream(f);
        int n = hin.read(head); hin.close();
        String m = sniff(n > 0 ? java.util.Arrays.copyOf(head, n) : new byte[0]);
        return resp(200, m == null ? "image/png" : m, new FileInputStream(f), cache);
    }

    // Solo https a servidores de internet: nada de la red de casa (localhost, 192.168…, 10.…) ni direcciones IP.
    static boolean publicUrl(String url) {
        try {
            URL x = new URL(url);
            if (!"https".equals(x.getProtocol())) return false;
            String h = x.getHost().toLowerCase(Locale.ROOT);
            if (h.isEmpty() || h.equals("localhost") || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".internal") || !h.contains(".")) return false;
            if (h.matches("[0-9.]+") || h.contains(":") || h.startsWith("[")) return false;
            return true;
        } catch (Exception e) { return false; }
    }

    // Si la caché de arte pasa de 2 GB, se borran las imágenes más antiguas hasta dejarla en 1,5 GB.
    void trimArt() {
        File[] fs = artDir.listFiles();
        if (fs == null) return;
        long total = 0;
        for (File f : fs) total += f.length();
        if (total <= ART_CACHE_MAX) return;
        java.util.Arrays.sort(fs, new java.util.Comparator<File>() {
            public int compare(File a, File b) { return Long.compare(a.lastModified(), b.lastModified()); }
        });
        for (File f : fs) { if (total <= ART_CACHE_MAX * 3 / 4) break; total -= f.length(); f.delete(); }
    }

    void fetchArt(String url, File f) throws Exception {
        String u = url;
        byte[] buf = null;
        for (int hop = 0; hop < 4; hop++) {
            if (!publicUrl(u)) throw new IOException("url no permitida");
            HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(15000); c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "Relicario/" + versionName() + " (Android)");
            c.setInstanceFollowRedirects(false);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                u = new URL(new URL(u), c.getHeaderField("Location")).toString(); c.disconnect(); continue;
            }
            if (code != 200) { c.disconnect(); throw new IOException("HTTP " + code); }
            buf = readAll(c.getInputStream(), ART_MAX);
            c.disconnect();
            if (sniff(buf) != null) break;
            String t = buf.length < 400 ? new String(buf, "UTF-8").trim() : "";
            if (t.isEmpty() || t.matches("(?s).*[\\r\\n<>].*") || hop == 3) throw new IOException("no es una imagen");
            // Resolver el enlace relativo, codificando cada trozo del nombre.
            String[] parts = t.split("/");
            StringBuilder enc = new StringBuilder();
            for (int i = 0; i < parts.length; i++) {
                if (i > 0) enc.append('/');
                enc.append(parts[i].equals("..") || parts[i].equals(".") ? parts[i] : URLEncoder.encode(parts[i], "UTF-8").replace("+", "%20"));
            }
            u = new URL(new URL(u), enc.toString()).toString();
        }
        File tmp = new File(f.getPath() + ".part");
        FileOutputStream o = new FileOutputStream(tmp);
        o.write(buf); o.close();
        if (!tmp.renameTo(f)) throw new IOException("no se pudo guardar");
    }

    // Música de la carpeta elegida, con soporte de «Range» para poder saltar dentro de la canción.
    WebResourceResponse media(String uri, Map<String, String> headers) throws IOException {
        if (uri == null) throw new IOException("sin uri");
        Uri u = Uri.parse(uri);
        ContentResolver cr = getContentResolver();
        String m = cr.getType(u);
        if (m == null) m = mime(uri);
        long len = -1;
        try { AssetFileDescriptor fd = cr.openAssetFileDescriptor(u, "r"); if (fd != null) { len = fd.getLength(); fd.close(); } } catch (Exception ignored) { }
        String range = null;
        for (Map.Entry<String, String> e : headers.entrySet()) if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();
        InputStream in = cr.openInputStream(u);
        if (in == null) throw new IOException("no se puede abrir");
        Map<String, String> h = new HashMap<>();
        h.put("Accept-Ranges", "bytes");
        if (range != null && len > 0 && range.startsWith("bytes=")) {
            String[] se = range.substring(6).split("-", -1);
            long start, end;
            if (se[0].trim().isEmpty()) { // «bytes=-N»: los últimos N bytes
                start = Math.max(0, len - Long.parseLong(se[1].trim())); end = len - 1;
            } else {
                start = Long.parseLong(se[0].trim());
                end = se.length > 1 && !se[1].trim().isEmpty() ? Math.min(Long.parseLong(se[1].trim()), len - 1) : len - 1;
            }
            long skipped = 0;
            while (skipped < start) { long k = in.skip(start - skipped); if (k <= 0) break; skipped += k; }
            h.put("Content-Range", "bytes " + start + "-" + end + "/" + len);
            h.put("Content-Length", String.valueOf(end - start + 1));
            return resp(206, m, in, h);
        }
        if (len > 0) h.put("Content-Length", String.valueOf(len));
        return resp(200, m, in, h);
    }
}
