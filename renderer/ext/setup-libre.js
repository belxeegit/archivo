// relicario 4.1.0 — Moverte por tu cuarto: una cámara suelta, con sus límites, para verlo todo de cerca sin atravesar nada.
//  · Con el mando: el stick izquierdo te mueve, el derecho gira y LT / RT alejan y acercan. Con el teclado: flechas, Q / E y Z / C.
//  · Con el ratón: arrastrar gira, el botón derecho mueve y la rueda acerca hacia donde apuntas.
// Aquí solo está la cámara; cuándo se usa lo decide meter-consola.js. Medidas en mm: x a la derecha, y arriba, z hacia ti.
(() => {
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), CERCA = 250, HOLGURA = 45;

  // T: three. api.p es dónde está la cámara y api.m, hacia dónde mira.
  function camara(T) {
    const V3 = () => new T.Vector3(), meta = V3(), dir = V3(), piv = V3(), rayo = V3(), der = V3(), aux = V3();
    const q = { yaw: 0, pit: 0 }, v = { yaw: 0, pit: 0 }; let L = null, h = 2000, lento = 0, girando = 0, raton = 0;
    const rumbo = (o, yaw, pit) => o.set(Math.sin(yaw) * Math.cos(pit), -Math.sin(pit), -Math.cos(yaw) * Math.cos(pit));
    // Lo primero que hay en esa dirección: una de las cajas que envuelven las cosas, la pared o el suelo.
    function toca(o, d) {
      let t = d.z < -0.01 ? (L.pared - o.z) / d.z : 6000; if (d.y < -0.01) t = Math.min(t, (L.suelo - o.y) / d.y); if (L.techo && d.y > 0.01) t = Math.min(t, (L.techo - o.y) / d.y); if (L.lados && Math.abs(d.x) > 0.01) t = Math.min(t, (L.lados[d.x > 0 ? 1 : 0] - o.x) / d.x);
      for (const c of L.cajas) {
        let a = 0, b = t; for (const k of ['x', 'y', 'z']) { const e = d[k]; if (Math.abs(e) < 1e-6) { if (o[k] < c[k][0] || o[k] > c[k][1]) { b = -1; break; } continue; } let s = (c[k][0] - o[k]) / e, u = (c[k][1] - o[k]) / e; if (s > u) [s, u] = [u, s]; a = Math.max(a, s); b = Math.min(b, u); } if (b >= a && a > 0) t = a;
      }
      return Math.max(1, t);
    }
    // La cámara no sale del cuarto, no se mete en nada y nunca pierde de vista el rincón.
    function encierra() {
      q.yaw = lim(q.yaw, -L.yaw, L.yaw); q.pit = lim(q.pit, L.pit[0], L.pit[1]);
      for (let n = 0; n < 3; n++) {
        const fondo = meta.z - L.pared, cx = meta.x + Math.tan(q.yaw) * fondo, cy = meta.y - Math.tan(q.pit) * (Math.abs(q.yaw) < 0.92 || !L.lados ? fondo / Math.cos(q.yaw) : Math.min(fondo / Math.max(0.01, Math.cos(q.yaw)), Math.abs(L.lados[q.yaw > 0 ? 1 : 0] - meta.x) / Math.sin(Math.abs(q.yaw)))); // el punto de la pared que queda en el centro
        const giro = Math.abs(q.yaw), deja = giro < 0.7 ? 0 : giro < 1.1 ? (giro - 0.7) * 5000 : 1e9; if (deja < 1e6) meta.x += lim(cx, L.mira.x[0] - deja, L.mira.x[1] + deja) - cx; else if (L.lados) { const k = q.yaw > 0 ? 1 : 0, cz = meta.z - Math.abs(L.lados[k] - meta.x) / Math.tan(giro); if (cz > 2300) meta.z += 2300 - cz; } // de lado, lo que cuenta es la pared de ese lado if (q.pit < 0.12 || cy > L.mira.y[1]) meta.y += lim(cy, L.mira.y[0], L.mira.y[1]) - cy;
        for (const k of ['x', 'y', 'z']) meta[k] = lim(meta[k], L[k][0], L[k][1]);
        for (const c of L.cajas) {
          let k0 = null, s0 = 0, m = 1e9; for (const k of ['x', 'y', 'z']) { const a = meta[k] - (c[k][0] - HOLGURA), b = c[k][1] + HOLGURA - meta[k]; if (a <= 0 || b <= 0) { k0 = null; m = -1; break; } if (b < m) { m = b; k0 = k; s0 = 1; } if (k === 'x' && a < m) { m = a; k0 = k; s0 = -1; } } // sale por delante, por arriba o por un lado
          if (k0 && m > 0) meta[k0] += s0 * m;
        }
      }
    }
    const api = {
      p: V3(), m: V3(),
      // Empieza donde esté la cámara ahora o, con «casa» ({ p, m }), se va a ver el cuarto entero. L: los límites y las cajas de las cosas.
      entra(cam, limites, casa) {
        L = limites; if (casa) { meta.copy(casa.p); dir.copy(casa.m).sub(casa.p).normalize(); } else { meta.copy(cam.position); cam.getWorldDirection(dir); }
        q.yaw = Math.atan2(dir.x, -dir.z); q.pit = Math.asin(lim(-dir.y, -1, 1)); api.p.copy(meta); v.yaw = q.yaw; v.pit = q.pit; h = toca(meta, dir); girando = raton = 0; api.pon();
      },
      cajas(l) { if (L) L.cajas = l; },
      pon() { rumbo(dir, v.yaw, v.pit); api.m.copy(api.p).addScaledVector(dir, 1000); },
      gira(dy, dp) { // alrededor de lo que hay en el centro
        if (!girando) { rumbo(dir, q.yaw, q.pit); h = lim(toca(meta, dir), CERCA, 3200); } girando = 0.25; piv.copy(meta).addScaledVector(rumbo(dir, q.yaw, q.pit), h); const y = lim(q.yaw + dy, -L.yaw, L.yaw), p = lim(q.pit + dp, L.pit[0], L.pit[1]); q.yaw = y; q.pit = p; meta.copy(piv).addScaledVector(rumbo(dir, y, p), -h); encierra();
      },
      mueve(dx, dy) { der.set(Math.cos(q.yaw), 0, Math.sin(q.yaw)); meta.addScaledVector(der, dx); meta.y += dy; girando = 0; encierra(); },
      acerca(k, hacia) { // k: qué parte del camino (negativo, alejarse); hacia: dirección, o el centro
        rumbo(dir, q.yaw, q.pit); const d = hacia || dir, t = toca(meta, d); meta.addScaledVector(d, k > 0 ? Math.min(t * k, Math.max(0, t - CERCA)) : Math.max(t, 500) * k); girando = 0; encierra();
      },
      lejos() { rumbo(dir, q.yaw, q.pit); return lim(toca(meta, dir), CERCA, 3200); },
      // Un fotograma. m: { x, y } moverse, { gx, gy } girar, z acercar (−1 a 1).
      paso(dt, m) {
        girando = Math.max(0, girando - dt);
        if (m) { if (m.gx || m.gy) api.gira(m.gx * 1.15 * dt, m.gy * 0.85 * dt); if (m.x || m.y) { const s = api.lejos() * 0.6 * dt; api.mueve(m.x * s, -m.y * s); } if (m.z) api.acerca(m.z * 1.25 * dt); }
        if (m && (m.x || m.y || m.gx || m.gy || m.z)) lento = 0; else lento = Math.max(0, lento - dt / 2); const k = 1 - Math.exp(-dt * (lento ? 4 : 9)); if (api.p.distanceToSquared(meta) < 0.01 && Math.abs(v.yaw - q.yaw) + Math.abs(v.pit - q.pit) < 1e-5) { api.p.copy(meta); v.yaw = q.yaw; v.pit = q.pit; } else { api.p.lerp(meta, k); v.yaw += (q.yaw - v.yaw) * k; v.pit += (q.pit - v.pit) * k; } api.pon();
      },
      // A ver una pared: la cámara va sola hasta p mirando a m.
      ve(p, m) { meta.copy(p); dir.copy(m).sub(p).normalize(); q.yaw = Math.atan2(dir.x, -dir.z); q.pit = Math.asin(lim(-dir.y, -1, 1)); girando = 0; lento = 1; encierra(); },
      get yaw() { return q.yaw; },
      // Arrastrar en puntos de pantalla (alto: el del dibujo). Con el botón derecho se mueve pegado al dedo.
      arrastra(dx, dy, mueve, alto) { if (mueve) { const s = api.lejos() * 2 * Math.tan((13 * Math.PI) / 180) / alto; api.mueve(-dx * s, dy * s); } else { api.gira(dx * 0.0042, dy * 0.0036); girando = 1; } },
      // Rueda: hacia lo que hay debajo del ratón (x, y de −1 a 1).
      rueda(d, x, y, cam) { rayo.set(x, y, 0.5).unproject(cam).sub(aux.setFromMatrixPosition(cam.matrixWorld)).normalize(); api.acerca(1 - Math.exp(-lim(d, -240, 240) / -620), d < 0 ? rayo : null); },
      _t: { q, meta, toca },
    };
    return api;
  }

  // Teclas mantenidas: solo cuentan mientras «escucha» devuelve algo.
  const tec = {}, TEC = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', q: 'q', e: 'e', z: 'z', c: 'c', '+': 'c', '=': 'c', '-': 'z', PageUp: 'z', PageDown: 'c' };
  const cual = (e) => TEC[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  addEventListener('keydown', (e) => { const k = !e.ctrlKey && !e.altKey && !e.metaKey && cual(e); if (k) tec[k] = 1; tec.may = e.shiftKey; }, true);
  addEventListener('keyup', (e) => { const k = cual(e); if (k) delete tec[k]; tec.may = e.shiftKey; }, true); addEventListener('blur', () => { for (const k in tec) delete tec[k]; });
  // Lo que se está pidiendo ahora mismo con el mando o el teclado. Con Mayúsculas, las flechas giran.
  const M = { x: 0, y: 0, gx: 0, gy: 0, z: 0 };
  function pide() {
    const z = (n) => (Math.abs(n) < 0.18 ? 0 : (n - Math.sign(n) * 0.18) / 0.82), t = (a) => (tec[a] ? 1 : 0); let x = 0, y = 0, a = 0;
    for (const g of navigator.getGamepads()) { if (!g) continue; const b = (i) => (g.buttons[i] ? g.buttons[i].value || +g.buttons[i].pressed : 0), dx = z(g.axes[0] || 0) || b(15) - b(14), dy = z(g.axes[1] || 0) || b(13) - b(12), c = b(7) - b(6); if (dx) x = dx; if (dy) y = dy; if (Math.abs(c) > 0.06) a = c; }
    const s = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 }, fx = t('r') - t('l'), fy = t('d') - t('u'), may = tec.may;
    M.x = x || (may ? 0 : fx); M.y = y || (may ? 0 : fy); M.gx = s.x || t('e') - t('q') || (may ? fx : 0); M.gy = s.y || (may ? fy : 0); M.z = a || t('c') - t('z'); return M;
  }
  window.RelicarioLibre = { camara, pide, get teclado() { return Object.keys(tec).some((k) => k !== 'may'); } };
})();
