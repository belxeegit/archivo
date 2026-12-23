package com.relicario.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaMetadataRetriever;
import android.net.ConnectivityManager;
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
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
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
        web.addJavascriptInterface(new CopyBridge(), "RelicarioCopia");
        web.addJavascriptInterface(new MusicBridge(), "RelicarioMusica");
        Musica.oyente = oyente;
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
        if (Musica.oyente == oyente) Musica.oyente = null; // la música sigue (Musica.java)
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

        /** Copia un texto (el código para entrar en GitHub). */
        @JavascriptInterface public void copiar(final String t) {
            ui.post(new Runnable() { public void run() {
                try { ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("relicario", t)); } catch (Exception ignored) { }
            } });
        }
        /** Abre una página de GitHub en el navegador. */
        @JavascriptInterface public void abrir(final String url) {
            if (url == null || !url.startsWith("https://github.com/")) return;
            ui.post(new Runnable() { public void run() {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
            } });
        }

        /** Petición HTTP al PC (solo direcciones de la red de casa). Responde con window.__pcDone(id, estado, texto). */
        @JavascriptInterface public void pc(final String id, final String method, final String url, final String headersJson, final String bodyB64, final int timeoutMs) {
            net.execute(new Runnable() { public void run() {
                int status = 0; String text = "";
                HttpURLConnection c = null;
                try {
                    URL u = new URL(url);
                    // 2.29.0: o entrar en GitHub (github.com/login no contesta a páginas web)
                    boolean entrar = "https".equals(u.getProtocol()) && "github.com".equals(u.getHost()) && u.getPath().startsWith("/login/");
                    if (!entrar && (!"http".equals(u.getProtocol()) || !isLocal(u.getHost()))) throw new IOException("solo red de casa");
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

    // ---------- Copia ligera (1.5): archivos de cada consola en el almacenamiento de la app ----------
    File copyDir() { File d = new File(getFilesDir(), "copia"); if (!d.exists()) d.mkdirs(); return d; }
    static boolean safeName(String n) { return n != null && n.matches("[\\w.-]+") && !n.startsWith("."); }

    class CopyBridge {
        /** Baja un archivo del PC a la copia (nombre.part → nombre). Avisa con __dlProgress(id, bytes, total) y __dlDone(id, ok, bytes). */
        @JavascriptInterface public void download(final String id, final String url, final String headersJson, final String name) {
            net.execute(new Runnable() { public void run() {
                boolean ok = false; long n = 0;
                HttpURLConnection c = null;
                File part = new File(copyDir(), name + ".part");
                try {
                    if (!safeName(name)) throw new IOException("nombre");
                    URL u = new URL(url);
                    // 2.29.0: o de la nube (tu repositorio privado de GitHub)
                    boolean nube = "https".equals(u.getProtocol()) && "api.github.com".equals(u.getHost());
                    if (!nube && (!"http".equals(u.getProtocol()) || !isLocal(u.getHost()))) throw new IOException("solo red de casa o la nube");
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(6000); c.setReadTimeout(60000);
                    JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson);
                    for (Iterator<String> it = h.keys(); it.hasNext(); ) { String k = it.next(); c.setRequestProperty(k, h.getString(k)); }
                    if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
                    long total = c.getContentLength();
                    long max = total > 0 ? total : 1536L * 1024 * 1024; // nunca más de lo anunciado (ni de 1,5 GB sin anunciar)
                    if (total > copyDir().getUsableSpace()) throw new IOException("sin sitio");
                    InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part);
                    try {
                        byte[] buf = new byte[65536]; int r; long last = 0;
                        while ((r = in.read(buf)) > 0) {
                            n += r;
                            if (n > max) throw new IOException("demasiado grande");
                            out.write(buf, 0, r);
                            long now = System.currentTimeMillis();
                            if (now - last > 300) { last = now; js("window.__dlProgress&&__dlProgress(" + JSONObject.quote(id) + "," + n + "," + total + ")"); }
                        }
                    } finally { out.close(); in.close(); }
                    if (total > 0 && n != total) throw new IOException("incompleto");
                    File f = new File(copyDir(), name); f.delete();
                    ok = part.renameTo(f);
                } catch (Exception e) {
                    part.delete();
                } finally { if (c != null) c.disconnect(); }
                js("window.__dlDone&&__dlDone(" + JSONObject.quote(id) + "," + ok + "," + n + ")");
            } });
        }
        /** Cambia de golpe los archivos nuevos de una consola (x.json.gz.new → x.json.gz…). */
        @JavascriptInterface public boolean commit(String platform) {
            if (!safeName(platform)) return false;
            boolean ok = true;
            for (String ext : new String[] { ".json.gz", ".pack", ".huellas" }) {
                File nw = new File(copyDir(), platform + ext + ".new"), f = new File(copyDir(), platform + ext);
                if (!nw.exists()) continue;
                f.delete(); ok &= nw.renameTo(f);
            }
            return ok;
        }
        /** Borra una consola de la copia. */
        @JavascriptInterface public void remove(String platform) {
            if (!safeName(platform)) return;
            File[] all = copyDir().listFiles();
            if (all != null) for (File f : all) if (f.getName().startsWith(platform + ".")) f.delete();
        }
        /** Archivos de la copia: [[nombre, bytes], …] */
        @JavascriptInterface public String files() {
            JSONArray a = new JSONArray();
            File[] all = copyDir().listFiles();
            if (all != null) for (File f : all) { JSONArray e = new JSONArray(); e.put(f.getName()); e.put(f.length()); a.put(e); }
            return a.toString();
        }
        @JavascriptInterface public long freeSpace() { return copyDir().getUsableSpace(); }
    }

    // ---------- Tu música (3.2.0): la toca el servicio Musica ----------
    final Musica.Oyente oyente = new Musica.Oyente() { public void cambia(String e) { js("window.__musica&&__musica(" + e + ")"); } };

    class MusicBridge {
        /** Pone una cola (ver Musica) y empieza por la de esa posición. */
        @JavascriptInterface public void pon(final String cola, final int pos) {
            ui.post(new Runnable() { public void run() { try { Musica.pon(MainActivity.this, cola, pos); } catch (Exception ignored) { } } });
        }
        /** La misma cola en otro orden, sin cortar la que suena. */
        @JavascriptInterface public void ordena(final String cola, final int pos) {
            ui.post(new Runnable() { public void run() { try { Musica.ordena(cola, pos); } catch (Exception ignored) { } } });
        }
        /** toca, pausa, siguiente, anterior, salta (n), busca (ms) */
        @JavascriptInterface public void haz(final String que, final int n) {
            ui.post(new Runnable() { public void run() {
                Musica m = Musica.yo; if (m == null) return;
                switch (que) {
                    case "toca": m.toca(); break;
                    case "pausa": m.pausa(); break;
                    case "siguiente": m.siguiente(); break;
                    case "anterior": m.anterior(); break;
                    case "salta": m.salta(n); break;
                    case "busca": m.busca(n); break;
                }
            } });
        }
        /** no | todo | una */
        @JavascriptInterface public void repite(final String r) { ui.post(new Runnable() { public void run() { Musica.repite = r; } }); }
        /** Pide el estado: llega por __musica, como cada cambio. */
        @JavascriptInterface public void estado() { ui.post(new Runnable() { public void run() { oyente.cambia(Musica.estado()); } }); }
        /** Junta los trozos de una canción grande en un archivo y los borra. */
        @JavascriptInterface public boolean une(String nombre, String trozosJson) {
            if (!safeName(nombre)) return false;
            File fin = new File(copyDir(), nombre), tmp = new File(copyDir(), nombre + ".part");
            boolean ok = false;
            try {
                JSONArray a = new JSONArray(trozosJson);
                OutputStream out = new FileOutputStream(tmp);
                try {
                    byte[] buf = new byte[65536]; int r;
                    for (int i = 0; i < a.length(); i++) {
                        if (!safeName(a.getString(i))) throw new IOException("nombre");
                        InputStream in = new FileInputStream(new File(copyDir(), a.getString(i)));
                        try { while ((r = in.read(buf)) > 0) out.write(buf, 0, r); } finally { in.close(); }
                    }
                } finally { out.close(); }
                fin.delete(); ok = tmp.renameTo(fin);
                for (int i = 0; i < a.length(); i++) new File(copyDir(), a.getString(i)).delete();
            } catch (Exception e) { ok = false; }
            if (!ok) tmp.delete();
            return ok;
        }
        /** Lo que dura una canción, en milisegundos (0 si no se puede leer). */
        @JavascriptInterface public int dura(String nombre) {
            if (!safeName(nombre)) return 0;
            MediaMetadataRetriever m = new MediaMetadataRetriever();
            try { m.setDataSource(new File(copyDir(), nombre).getPath()); return Integer.parseInt(m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)); }
            catch (Exception e) { return 0; }
            finally { try { m.release(); } catch (Exception ignored) { } }
        }
        /** ¿Con qué internet está el móvil? wifi (o cualquiera sin límite), datos o nada. */
        @JavascriptInterface public String red() {
            ConnectivityManager c = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            return c.getActiveNetwork() == null ? "nada" : c.isActiveNetworkMetered() ? "datos" : "wifi";
        }
        /** ¿Se queda la pantalla encendida? Escuchando música, no. */
        @JavascriptInterface public void pantalla(final boolean encendida) {
            ui.post(new Runnable() { public void run() {
                if (encendida) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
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
            if (p.startsWith("/copia/")) return copyFile(p.substring(7));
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

    // /copia/img/<consola>/<desde>/<largo> → un JPEG dentro del .pack; /copia/<archivo> → el archivo tal cual.
    WebResourceResponse copyFile(String rest) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "max-age=86400");
        try {
            if (rest.startsWith("img/")) {
                String[] a = rest.split("/");
                if (a.length != 4 || !safeName(a[1])) throw new IOException("ruta");
                long off = Long.parseLong(a[2]); int len = Integer.parseInt(a[3]);
                if (len <= 0 || len > 4 * 1024 * 1024) throw new IOException("largo");
                RandomAccessFile f = new RandomAccessFile(new File(copyDir(), a[1] + ".pack"), "r");
                byte[] b = new byte[len];
                try { f.seek(off); f.readFully(b); } finally { f.close(); }
                return new WebResourceResponse("image/jpeg", null, 200, "OK", h, new ByteArrayInputStream(b));
            }
            if (!safeName(rest)) throw new IOException("nombre");
            File f = new File(copyDir(), rest);
            if (!f.exists()) throw new IOException("no está");
            h.put("Cache-Control", "no-cache");
            return new WebResourceResponse("application/octet-stream", null, 200, "OK", h, new FileInputStream(f));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", null, 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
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
