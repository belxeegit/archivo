// 2.19.4: cambiar de canción sin entrar en relicario.
// Las teclas multimedia del teclado (⏭ ⏮ ⏯) y los toques de los auriculares (doble toque = siguiente, etc.)
// llegan a la app por la Media Session de Chromium, que Windows enseña también en su panel de volumen.
// Solo añade controles: no cambia cómo suena nada.
(function () {
  const M = window.Music;
  const ms = navigator.mediaSession;
  if (!M || !ms) return;

  const set = (action, fn) => { try { ms.setActionHandler(action, fn); } catch (e) { /* acción no soportada */ } };
  set('nexttrack', () => M.next());
  set('previoustrack', () => {
    if (M.libMode) return M.prev();
    // Tu música de fondo no tiene «anterior»: vuelve al principio de la canción.
    M.seek(0);
  });
  set('play', () => { const c = M.current(); if (!c || !c.playing) M.toggle(); });
  set('pause', () => { const c = M.current(); if (c && c.playing) M.toggle(); });
  set('stop', () => { const c = M.current(); if (c && c.playing) M.toggle(); });

  // Nombre, juego y carátula de lo que suena (lo que enseña Windows al pulsar las teclas).
  let lastKey = '';
  const paint = (c) => {
    ms.playbackState = c ? (c.playing ? 'playing' : 'paused') : 'none';
    if (!c) return;
    const P = window.MusicaPantalla;
    const info = (P && P.nowInfo && P.nowInfo()) || null;
    const title = (info && info.title) || c.title || '';
    const game = (info && info.game) || '';
    const cover = (P && P.nowCover && P.nowCover()) || (info && info.cover) || '';
    const key = title + '|' + game + '|' + cover;
    if (key === lastKey) return;
    lastKey = key;
    try {
      ms.metadata = new MediaMetadata({
        title, artist: game, album: 'relicario',
        artwork: cover ? [{ src: new URL(cover, location.href).href }] : [],
      });
    } catch (e) { /* sin metadatos, las teclas siguen funcionando */ }
  };
  M.onChange(paint);
  paint(M.current());
})();
