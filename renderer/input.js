// Entrada: mando (Gamepad API, funciona con Xbox, PlayStation, Switch Pro y la mayoría de mandos USB/Bluetooth)
// y teclado. Todo se traduce a "acciones" con nombre, así la interfaz no sabe de botones.
//
// Acciones: up, down, left, right, accept, back, prev, next (LB/RB), pagePrev, pageNext (LT/RT), mark (X / □), menu, music, song (R3: otra canción siempre), mute (L3 / S: silenciar la música), musicHold (mantener Y: pantalla Música)
(function () {
  const listeners = [];
  const emit = (action, source) => listeners.forEach((fn) => fn(action, source));

  // Botones del mapeo "standard" de la Gamepad API.
  const PAD = { 0: 'accept', 1: 'back', 2: 'mark', 3: 'music', 4: 'prev', 5: 'next', 6: 'pagePrev', 7: 'pageNext', 9: 'menu', 8: 'profile', 10: 'mute', 11: 'song',
                12: 'up', 13: 'down', 14: 'left', 15: 'right' };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
                 Enter: 'accept', ' ': 'accept', Escape: 'back', Backspace: 'back',
                 q: 'prev', e: 'next', PageUp: 'pagePrev', PageDown: 'pageNext', z: 'pagePrev', c: 'pageNext',
                 m: 'menu', F1: 'menu', n: 'music', N: 'musicHold', j: 'mark', p: 'profile', s: 'mute' };
  const REPEATABLE = new Set(['up', 'down', 'left', 'right', 'prev', 'next', 'pagePrev', 'pageNext']);
  const HOLD_MS = 650, FIRST_DELAY = 380, REPEAT_EVERY = 95, DEADZONE = 0.5;

  window.addEventListener('keydown', (ev) => {
    const a = KEYS[ev.key] || KEYS[ev.key.toLowerCase?.()];
    if (!a) return;
    // Escribiendo en un cuadro de texto, las teclas son para el texto (salvo Esc, que sale).
    const t = ev.target;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable) && ev.key !== 'Escape') return;
    if (ev.repeat && !REPEATABLE.has(a)) return;
    ev.preventDefault();
    emit(a, 'keyboard');
  });

  // 3.6.1: con un emulador abierto y delante, el mando es suyo: relicario no hace nada con esos botones (lo que siga pulsado al
  // volver tampoco cuenta hasta soltarlo).
  const ajeno = () => !!(window.RelicarioRA && window.RelicarioRA.abierto && !document.hasFocus()) || !!(window.RelicarioMeter && window.RelicarioMeter.dentro);
  const held = {}; // acción -> { since, last }
  function poll(now) {
    const pressed = new Set();
    for (const gp of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!gp) continue;
      gp.buttons.forEach((b, i) => { if (b.pressed && PAD[i]) pressed.add(PAD[i]); });
      const [x = 0, y = 0] = gp.axes;
      if (x < -DEADZONE) pressed.add('left');
      if (x > DEADZONE) pressed.add('right');
      if (y < -DEADZONE) pressed.add('up');
      if (y > DEADZONE) pressed.add('down');
    }
    if (ajeno()) for (const a of pressed) held[a] = { since: Infinity, last: Infinity, fired: true };
    for (const a of pressed) {
      const h = held[a];
      // 1.3: Y («Otra canción») suena al soltar; si se mantiene, abre la pantalla Música (acción musicHold).
      if (a === 'music') {
        if (!h) held[a] = { since: now, last: now };
        else if (!h.fired && now - h.since > HOLD_MS) { h.fired = true; emit('musicHold', 'gamepad'); }
        continue;
      }
      if (!h) { held[a] = { since: now, last: now }; emit(a, 'gamepad'); }
      else if (REPEATABLE.has(a) && now - h.since > FIRST_DELAY && now - h.last > REPEAT_EVERY) {
        h.last = now; emit(a, 'gamepad');
      }
    }
    for (const a of Object.keys(held)) if (!pressed.has(a)) {
      if (a === 'music' && !held[a].fired) emit('music', 'gamepad');
      delete held[a];
    }
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);

  window.addEventListener('gamepadconnected', (e) => document.body.classList.add('has-gamepad'));

  // Un stick (ejes i e i+1): {x, y} entre -1 y 1, con zona muerta.
  function stick(i) {
    let x = 0, y = 0; if (ajeno()) return { x, y };
    for (const gp of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!gp || gp.axes.length < i + 2) continue;
      if (Math.abs(gp.axes[i]) > Math.abs(x)) x = gp.axes[i];
      if (Math.abs(gp.axes[i + 1]) > Math.abs(y)) y = gp.axes[i + 1];
    }
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    return { x: dz(x), y: dz(y) };
  }
  window.Input = { on: (fn) => listeners.push(fn), emit, rightStick: () => stick(2), leftStick: () => stick(0) };
})();
