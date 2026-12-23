// 3.4.2: acabado de la interfaz. Se elige en Ajustes → Pantalla y tema → «Acabado»:
//   Fino (de serie): los mismos títulos, con marcos finos, botones de mando redondos y listas seguidas.
//   Limpio: letra sencilla en los títulos, casi sin marcos y lo elegido en blanco.
//   El de siempre: sin clase en <html>, la interfaz de antes tal cual.
// Todo el diseño está en acabado.css; aquí solo se pone la clase.
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const STYLES = [['fino', 'Fino'], ['limpio', 'Limpio'], ['siempre', 'El de siempre']];
  const cur = () => { const v = (B.config.ui || {}).acabado; return STYLES.some((s) => s[0] === v) ? v : 'fino'; };

  function apply() {
    const r = document.documentElement, st = cur();
    r.classList.toggle('acabado', st !== 'siempre');
    r.classList.toggle('acabado-fino', st === 'fino');
    r.classList.toggle('acabado-limpio', st === 'limpio');
  }

  B.registerSetting({
    label: 'Acabado', section: 'pantalla',
    value: () => STYLES.find((s) => s[0] === cur())[1],
    change: (d) => {
      const i = STYLES.findIndex((s) => s[0] === cur());
      B.config.ui.acabado = STYLES[(i + d + STYLES.length) % STYLES.length][0];
      apply();
      const f = document.querySelector('#settings .setting.focused'); // las filas cambian de alto: que no se quede tapada
      if (f) f.scrollIntoView({ block: 'nearest' });
    },
  });
  apply();
})();
