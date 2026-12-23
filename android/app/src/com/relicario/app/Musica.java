package com.relicario.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.RandomAccessFile;

/**
 * Tu música (3.2.0): toca la cola que manda la página (android/escaner/musica.js) y sigue con la pantalla apagada o con la
 * app cerrada. Se maneja también desde la notificación, la pantalla de bloqueo y los auriculares.
 * La cola y la posición son de aquí mientras suena; la página solo las pinta (Oyente). Todo va en el hilo principal.
 * Cada canción: { i: id, f: archivo en files/copia, t: título, g: juego, c: compositores, p: [paquete, desde, largo] (carátula) }.
 */
public class Musica extends Service implements MediaPlayer.OnPreparedListener, MediaPlayer.OnCompletionListener, MediaPlayer.OnErrorListener, AudioManager.OnAudioFocusChangeListener {
    interface Oyente { void cambia(String estado); }

    static final String CANAL = "musica", SIG = "siguiente", ANT = "anterior", ALT = "alterna", FIN = "fin";
    static final int NOTA = 1;
    static final long EN_PAUSA = 15 * 60000; // tras este rato en pausa se quita sola
    static Oyente oyente = null;
    static Musica yo = null;
    // Lo que la página quiere que suene, hasta que el servicio arranca.
    private static JSONArray colaNueva = null;
    private static int posNueva = 0;
    static String repite = "no"; // no | todo | una

    JSONArray cola = new JSONArray();
    int pos = 0;
    MediaPlayer mp = null;
    boolean lista = false, quiere = false, vuelve = false; // cargada · debe sonar · la paró una llamada y luego sigue
    int alEmpezar = 0, fallos = 0;
    MediaSession sesion;
    Bitmap caratula = null;
    AudioManager audio;
    final Handler hilo = new Handler(Looper.getMainLooper());
    final Runnable cierra = new Runnable() { public void run() { if (!quiere) stopSelf(); } };
    final BroadcastReceiver sinCascos = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pausa(); } // se han desenchufado: que no salga por el altavoz
    };

    // ---------- Lo que pide la página ----------
    static void pon(Context c, String json, int p) throws JSONException {
        JSONArray a = new JSONArray(json);
        if (p < 0 || p >= a.length()) return;
        colaNueva = a; posNueva = p;
        if (yo != null) yo.estrena(); else c.startService(new Intent(c, Musica.class));
    }
    /** Cambia el orden de la cola sin cortar la que suena (que tiene que ser la de esa posición). */
    static void ordena(String json, int p) throws JSONException {
        JSONArray a = new JSONArray(json);
        if (yo == null || p < 0 || p >= a.length() || !a.getJSONObject(p).optString("i").equals(yo.actual().optString("i"))) return;
        yo.cola = a; yo.pos = p; yo.avisa();
    }

    // ---------- Vida del servicio ----------
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        yo = this;
        audio = (AudioManager) getSystemService(AUDIO_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Música", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
        sesion = new MediaSession(this, "relicario");
        sesion.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { toca(); }
            @Override public void onPause() { pausa(); }
            @Override public void onStop() { pausa(); }
            @Override public void onSkipToNext() { siguiente(); }
            @Override public void onSkipToPrevious() { anterior(); }
            @Override public void onSeekTo(long ms) { busca((int) ms); }
        });
        sesion.setSessionActivity(abreApp());
        registerReceiver(sinCascos, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (colaNueva != null) estrena();
        if (SIG.equals(a)) siguiente();
        else if (ANT.equals(a)) anterior();
        else if (ALT.equals(a)) { if (quiere) pausa(); else toca(); }
        else if (FIN.equals(a) && !quiere) stopSelf();
        if (cola.length() == 0) stopSelf();
        return START_NOT_STICKY;
    }

    /** Quitas la app de las recientes: si está sonando sigue; si estaba en pausa, se va del todo. */
    @Override public void onTaskRemoved(Intent i) { if (!quiere) stopSelf(); }

    @Override public void onDestroy() {
        hilo.removeCallbacksAndMessages(null);
        try { unregisterReceiver(sinCascos); } catch (IllegalArgumentException ignored) { }
        quiere = false;
        suelta();
        audio.abandonAudioFocus(this);
        sesion.setActive(false); sesion.release();
        yo = null;
        avisa();
        super.onDestroy();
    }

    // ---------- Tocar ----------
    JSONObject actual() { JSONObject o = cola.optJSONObject(pos); return o == null ? new JSONObject() : o; }

    void estrena() {
        cola = colaNueva; pos = posNueva; colaNueva = null; fallos = 0;
        carga(true, 0);
    }

    void suelta() { if (mp != null) { mp.reset(); mp.release(); mp = null; } lista = false; }

    void carga(boolean suena, int desde) {
        suelta();
        quiere = suena; alEmpezar = desde; vuelve = false;
        JSONObject s = actual();
        caratula = leeCaratula(s.optJSONArray("p"));
        if (suena && !foco()) quiere = false;
        muestra(); avisa();
        mp = new MediaPlayer();
        try {
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mp.setOnPreparedListener(this); mp.setOnCompletionListener(this); mp.setOnErrorListener(this);
            String f = s.optString("f");
            if (!MainActivity.safeName(f)) throw new java.io.IOException("nombre");
            mp.setDataSource(new File(new File(getFilesDir(), "copia"), f).getPath());
            mp.prepareAsync();
        } catch (Exception e) {
            final MediaPlayer rota = mp;
            hilo.post(new Runnable() { public void run() { if (mp == rota) falla(); } });
        }
    }

    @Override public void onPrepared(MediaPlayer m) {
        if (m != mp) return;
        lista = true; fallos = 0;
        if (alEmpezar > 0) m.seekTo(alEmpezar);
        if (quiere) m.start();
        muestra(); avisa();
    }

    @Override public void onCompletion(MediaPlayer m) {
        if (m != mp || !lista) return;
        if ("una".equals(repite)) { m.seekTo(0); m.start(); muestra(); avisa(); return; }
        if (pos + 1 < cola.length()) { pos++; carga(true, 0); return; }
        pos = 0; carga("todo".equals(repite), 0); // se acaba la cola: se queda en la primera, en pausa
        if (!quiere) descansa();
    }

    @Override public boolean onError(MediaPlayer m, int que, int extra) { if (m == mp) falla(); return true; }

    /** Una canción que no se puede leer se salta; si van varias seguidas, se para. */
    void falla() {
        fallos++;
        if (quiere && fallos < Math.min(4, cola.length()) && (pos + 1 < cola.length() || "todo".equals(repite))) { int f = fallos; pos = (pos + 1) % cola.length(); carga(true, 0); fallos = f; return; }
        suelta(); quiere = false; muestra(); avisa(); descansa();
    }

    void toca() {
        if (cola.length() == 0) return;
        hilo.removeCallbacks(cierra);
        vuelve = false;
        if (mp == null) { fallos = 0; carga(true, 0); return; }
        if (!foco()) return;
        quiere = true;
        if (lista) { mp.setVolume(1f, 1f); mp.start(); }
        muestra(); avisa();
    }

    void pausa() {
        vuelve = false;
        if (!quiere) return;
        quiere = false;
        if (lista) mp.pause();
        muestra(); avisa(); descansa();
    }

    void descansa() { hilo.removeCallbacks(cierra); hilo.postDelayed(cierra, EN_PAUSA); }

    void siguiente() {
        if (cola.length() == 0) return;
        fallos = 0; pos = (pos + 1) % cola.length(); carga(true, 0);
    }
    void anterior() {
        if (cola.length() == 0) return;
        if (tiempo() > 4000 || pos == 0) { busca(0); return; }
        fallos = 0; pos--; carga(true, 0);
    }
    void salta(int p) { if (p >= 0 && p < cola.length()) { fallos = 0; pos = p; carga(true, 0); } }
    void busca(int ms) {
        if (lista) mp.seekTo(Math.max(0, Math.min(ms, mp.getDuration()))); else alEmpezar = Math.max(0, ms);
        sesionEstado(Math.max(0, ms)); avisa();
    }
    int tiempo() { return lista ? mp.getCurrentPosition() : alEmpezar; }

    // ---------- Llamadas y otras apps que suenan ----------
    @SuppressWarnings("deprecation")
    boolean foco() { return audio.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED; }

    @Override public void onAudioFocusChange(int c) {
        if (c == AudioManager.AUDIOFOCUS_LOSS) pausa();
        else if (c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { boolean sonaba = quiere; pausa(); vuelve = sonaba; }
        else if (c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) { if (lista) mp.setVolume(.25f, .25f); }
        else if (c == AudioManager.AUDIOFOCUS_GAIN) { if (lista) mp.setVolume(1f, 1f); if (vuelve) toca(); }
    }

    // ---------- Notificación y pantalla de bloqueo ----------
    PendingIntent abreApp() {
        return PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    PendingIntent orden(String a) { return PendingIntent.getService(this, 0, new Intent(this, Musica.class).setAction(a), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    Bitmap leeCaratula(JSONArray p) {
        try {
            if (p == null || !MainActivity.safeName(p.optString(0))) return null;
            int largo = p.getInt(2); if (largo <= 0 || largo > 4 * 1024 * 1024) return null;
            RandomAccessFile f = new RandomAccessFile(new File(new File(getFilesDir(), "copia"), p.getString(0) + ".pack"), "r");
            byte[] b = new byte[largo];
            try { f.seek(p.getLong(1)); f.readFully(b); } finally { f.close(); }
            return BitmapFactory.decodeByteArray(b, 0, b.length);
        } catch (Exception e) { return null; }
    }

    void sesionEstado(long t) {
        sesion.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO)
            .setState(quiere ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, t, quiere && lista ? 1f : 0f).build());
    }

    @SuppressWarnings("deprecation")
    void muestra() {
        JSONObject s = actual();
        MediaMetadata.Builder d = new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, s.optString("t"))
            .putString(MediaMetadata.METADATA_KEY_ARTIST, s.optString("g")).putString(MediaMetadata.METADATA_KEY_ALBUM, s.optString("c"));
        if (lista) d.putLong(MediaMetadata.METADATA_KEY_DURATION, mp.getDuration());
        if (caratula != null) d.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, caratula);
        sesion.setMetadata(d.build());
        sesionEstado(tiempo());
        sesion.setActive(true);

        Notification.Builder n = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
        n.setSmallIcon(R.drawable.nota).setContentTitle(s.optString("t")).setContentText(s.optString("g")).setLargeIcon(caratula)
            .setContentIntent(abreApp()).setDeleteIntent(orden(FIN)).setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false).setOngoing(quiere)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Anterior", orden(ANT)).build())
            .addAction(new Notification.Action.Builder(quiere ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, quiere ? "Pausa" : "Seguir", orden(ALT)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Siguiente", orden(SIG)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(sesion.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTA, n.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTA, n.build());
        } catch (RuntimeException e) { // Android no deja empezar desde segundo plano: sigue sin ella hasta que abras la app
            android.util.Log.w("relicario", "Música: " + e.getMessage());
        }
    }

    // ---------- Contárselo a la página ----------
    /** { vivo, pos, i, suena, t, d } — t y d en milisegundos. */
    static String estado() {
        JSONObject o = new JSONObject();
        try {
            o.put("vivo", yo != null && yo.cola.length() > 0);
            if (yo != null) { o.put("pos", yo.pos).put("i", yo.actual().optString("i")).put("suena", yo.quiere).put("t", yo.tiempo()).put("d", yo.lista ? yo.mp.getDuration() : 0); }
        } catch (JSONException ignored) { }
        return o.toString();
    }
    void avisa() { if (oyente != null) oyente.cambia(estado()); }
}
