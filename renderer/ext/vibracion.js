// Vibración del mando, solo en tres momentos: al rasgar un sobre, al salir una carta dorada y al encenderse un objeto de la
// Vitrina. Moverse no vibra. Si lo último que se tocó fue el teclado o el ratón, tampoco. Se quita en Ajustes → «Vibración del mando».
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  // [milisegundos, motor grave, motor agudo], de 0 a 1.
  const TOQUES = { sobre: [130, 0.25, 0.55], dorada: [420, 0.65, 0.4], objeto: [90, 0, 0.22] };
  const on = () => { try { return !(B.config.ui && B.config.ui.vibracion === false); } catch (e) { return true; } };
  let conMando = false, ultimo = '', cuando = -1e9;
  window.Input.on((a, origen) => { conMando = origen === 'gamepad'; });
  addEventListener('pointerdown', () => { conMando = false; }, true);

  function vibra(nombre, siempre) {
    const t = TOQUES[nombre];
    if (!t || !on() || !(conMando || siempre) || !navigator.getGamepads) return;
    const ya = performance.now(), seguida = nombre === ultimo && ya - cuando < 700; // al girar todas las cartas, un solo toque
    ultimo = nombre; cuando = ya;
    if (seguida) return;
    for (const gp of navigator.getGamepads()) {
      const m = gp && gp.vibrationActuator;
      if (!m || !m.playEffect) continue;
      try { Promise.resolve(m.playEffect('dual-rumble', { duration: t[0], strongMagnitude: t[1], weakMagnitude: t[2] })).catch(() => {}); } catch (e) { /* este mando no vibra */ }
    }
  }
  window.RelicarioVibra = vibra;

  B.registerSetting({
    label: 'Vibración del mando', section: 'musica',
    value: () => (on() ? 'Sí' : 'No'),
    change: () => { B.config.ui = B.config.ui || {}; B.config.ui.vibracion = !on(); vibra('sobre', true); },
  });
})();
