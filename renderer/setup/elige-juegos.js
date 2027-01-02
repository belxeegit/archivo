// relicario — Elegir qué juegos van en una balda de «Tu setup»: todas tus carátulas, por consolas, y A para ponerlas o quitarlas.
const COL = 9, LOTE = COL * 10;
export function elector({ B, ui, suena, avisa }) {
  const caja = document.createElement('div'); caja.className = 'su-elige'; caja.innerHTML = '<header><b></b><span></span></header><nav></nav><div class="su-e-rej"></div>'; ui.append(caja);
  const tit = caja.querySelector('b'), cuenta = caja.querySelector('span'), nav = caja.querySelector('nav'), rej = caja.querySelector('.su-e-rej'); let P = null;
  const letra = (q) => { const c = String(q.t).normalize('NFD').replace(/[^a-z0-9]/gi, '')[0] || '#'; return /\d/.test(c) ? '#' : c.toUpperCase(); };
  const numero = () => { cuenta.textContent = `${P.sel.size} de ${P.max} como mucho`; };
  // Las carátulas se ponen por tandas, según se baja: con miles de juegos no se espera a nada.
  function mas(hasta) {
    while (P.hechas < P.l.length && P.hechas <= hasta) for (const q of P.l.slice(P.hechas, (P.hechas += LOTE))) {
      const b = document.createElement('button'), u = q.img; b.type = 'button'; b.setAttribute('aria-pressed', P.sel.has(q.k)); b.setAttribute('aria-label', q.t); b.title = q.t;
      const sin = () => { const e = document.createElement('em'); e.textContent = q.t; b.replaceChildren(e); }; if (u) { const i = new Image(); i.loading = 'lazy'; i.decoding = 'async'; i.alt = ''; i.onerror = sin; i.src = u; b.append(i); } else sin();
      const n = rej.children.length; b.onclick = () => { b.blur(); P.i = n; cambia(); foco(); }; rej.append(b);
    }
  }
  function foco() { const q = P.l[P.i]; mas(P.i + LOTE / 2); const a = rej.querySelector('.foco'), b = rej.children[P.i]; if (a) a.classList.remove('foco'); if (b) { b.classList.add('foco'); const r = b.getBoundingClientRect(), v = rej.getBoundingClientRect(), m = r.height * 0.35; if (r.top < v.top + m) rej.scrollTop += r.top - v.top - m; else if (r.bottom > v.bottom - m) rej.scrollTop += r.bottom - v.bottom + m; } tit.textContent = q ? q.t : P.titulo; if (q && q.s) { const s = document.createElement('small'); s.textContent = q.s; tit.append(s); } }
  function apartado(i) {
    P.a = (i + P.ap.length) % P.ap.length; const a = P.ap[P.a]; P.l = a.p === 'si' ? P.lista.filter((q) => P.sel.has(q.k)) : a.p ? P.lista.filter((q) => q.p === a.p) : P.lista; P.i = 0; P.hechas = 0; rej.replaceChildren(); rej.scrollTop = 0;
    [...nav.children].forEach((b, j) => { b.setAttribute('aria-pressed', j === P.a); if (j === P.a) nav.scrollLeft = b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2; }); if (!P.l.length) { const p = document.createElement('p'); p.textContent = 'Aún no has elegido ninguno'; rej.append(p); } foco();
  }
  function cambia() { const q = P.l[P.i]; if (!q) return; if (P.sel.has(q.k)) P.sel.delete(q.k); else if (P.sel.size >= P.max) { avisa(`Aquí caben ${P.max} juegos como mucho: quita alguno antes`); return; } else P.sel.add(q.k); rej.children[P.i].setAttribute('aria-pressed', P.sel.has(q.k)); suena('clic'); numero(); }
  const marcas = () => [...rej.children].forEach((b, i) => { if (P.l[i]) b.setAttribute('aria-pressed', P.sel.has(P.l[i].k)); });
  function pon(l) { P.sel = new Set(l); suena('clic'); numero(); if (P.ap[P.a].p === 'si') apartado(P.a); else marcas(); }
  function salta(d) { const n = P.l.length; if (!n) return; let i = P.i; const k = letra(P.l[i]); if (d > 0) { while (i < n && letra(P.l[i]) === k) i++; if (i >= n) return; } else { while (i > 0 && letra(P.l[i - 1]) === k) i--; if (i === P.i && i > 0) { i--; const p = letra(P.l[i]); while (i > 0 && letra(P.l[i - 1]) === p) i--; } } if (i !== P.i) { P.i = i; suena('paso'); foco(); } }
  const A = {
    get activo() { return !!P; },
    // ya: los que tiene puestos; azar(): otros tantos, elegidos solos; fin(lista): los que quedan, o null si no se ha tocado nada.
    abre({ titulo, lista, ya, max, azar, fin }) {
      P = { titulo, lista, sel: new Set(ya), ya: [...ya].sort().join(), max, azar, fin, ap: [{ p: 'si', t: 'Elegidos' }, { p: '', t: 'Todos' }, ...[...new Map(lista.map((q) => [q.p, q.s || q.p]))].map(([p, t]) => ({ p, t }))], a: 1, i: 0, l: [], hechas: 0 };
      nav.replaceChildren(...P.ap.map((a, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = a.t; b.onclick = () => { b.blur(); suena('paso'); apartado(i); }; return b; })); ui.dataset.elige = ''; numero(); apartado(ya.size ? 0 : 1);
    },
    cierra(vale) { if (!P) return; const { fin, sel, ya } = P, l = [...sel]; P = null; delete ui.dataset.elige; if (vale) fin([...l].sort().join() === ya ? null : l); setTimeout(() => { if (!P) rej.replaceChildren(); }, 400); },
    accion(a) {
      if (!P) return; const d = { izq: -1, der: 1, arr: -COL, aba: COL }[a], n = P.l.length;
      if (d && n) { let i = P.i + d; if (a === 'aba' && i >= n && Math.floor(P.i / COL) < Math.floor((n - 1) / COL)) i = n - 1; if (i >= 0 && i < n) { P.i = i; suena('paso'); foco(); } }
      if (a === 'ok') cambia(); if (a === 'lb' || a === 'rb') { suena('paso'); apartado(P.a + (a === 'rb' ? 1 : -1)); } if (a === 'lt' || a === 'rt') salta(a === 'rt' ? 1 : -1); if (a === 'x') pon(P.azar()); if (a === 'y') pon([]); if (a === 'no' || a === 'st') { suena('posa'); A.cierra(true); }
    },
    pistas: () => [['A', 'Poner o quitar'], ['LB RB', 'Consola'], ['LT RT', 'Letra'], ['X', 'Al azar'], ['Y', 'Quitar todos'], ['B', 'Listo']],
  };
  rej.addEventListener('scroll', () => { if (P && rej.scrollTop + rej.clientHeight * 2 > rej.scrollHeight) mas(P.hechas); }, { passive: true });
  return A;
}
