// Фон: волна по сетке точек. Один canvas, фиксированный по вьюпорту.
// Рисуется каждый кадр (60 fps), без теней и фильтров. Точки — 3px квадраты.
(() => {
  const canvas = document.getElementById('dots');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const DOT = 3;              // максимальный размер точки, CSS px
  // Три волны: две дают смещение, третья — яркость. У каждой своя скорость,
  // частота и медленно вращающееся направление.
  // w — минимальная скорость. Фактическая плавно ходит от 1x до 5x.
  // ramp/off — период и фаза этой качки; acc/dirAcc копят фазу и поворот.
  const WAVES = [
    { k: 0.011, w: 2.6, a: 4.0, dir: 0.60, spin: 0.060, ramp: 0.50, off: 0.0, acc: 0, dirAcc: 0.60 },
    { k: 0.019, w: 0.9, a: 3.0, dir: -1.20, spin: -0.045, ramp: 0.35, off: 2.1, acc: 0, dirAcc: -1.20 },
  ];
  const BRIGHT = { k: 0.006, w: 0.7, dir: 0.15, spin: 0.030, ramp: 0.25, off: 4.2, acc: 0, dirAcc: 0.15 };
  const PARALLAX = 0.08;      // доля прокрутки: фон почти стоит, текст «парит»
  const DRIFT_X = 5, DRIFT_Y = 2.4;   // собственный дрейф, px/с

  let w = 0, h = 0, dpr = 1, gap = 28, cols = 0, rows = 0;
  let bx = null, by = null;              // экранные координаты сетки
  let px = null, py = null;              // фазы волн смещения
  let pxb = null, pyb = null;            // фазы волны яркости
  let start = 0, lastT = 0, raf = 0, resizeRaf = 0;
  let camTarget = 0, cam = 0;            // вертикальный сдвиг камеры, px

  const layout = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Смена canvas.width сбрасывает состояние контекста.
    ctx.fillStyle = '#fff';

    // Плотность ограничена: не больше ~2.4 тыс. точек даже на 4K.
    const base = w < 640 ? 32 : 28;
    gap = Math.max(base, Math.ceil(Math.sqrt((w * h) / 2400)));
    cols = Math.ceil(w / gap) + 3;
    rows = Math.ceil(h / gap) + 3;

    bx = new Float32Array(cols);
    by = new Float32Array(rows);
    // фазы волн: по колонкам (x-часть) и по строкам (y-часть + время)
    px = WAVES.map(() => new Float32Array(cols));
    py = WAVES.map(() => new Float32Array(rows));
    pxb = new Float32Array(cols);
    pyb = new Float32Array(rows);
  };

  // Волна и дрейф — в экранных координатах: фаза непрерывна, без скачков.
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);

    const camX = t * DRIFT_X;
    const camY = t * DRIFT_Y + cam;
    const i0 = Math.floor(camX / gap) - 1;
    const j0 = Math.floor(camY / gap) - 1;

    for (let i = 0; i < cols; i++) bx[i] = (i0 + i) * gap - camX;
    for (let j = 0; j < rows; j++) by[j] = (j0 + j) * gap - camY;

    // Скорость каждой волны плавно ходит 1x..5x, направление поворачивается.
    // Фазы копятся: скорость меняется без разрыва.
    const dt = lastT ? Math.min(0.1, t - lastT) : 0;
    lastT = t;
    for (let n = 0; n < WAVES.length; n++) {
      const wv = WAVES[n];
      const sp = 1 + 4 * (0.5 + 0.5 * Math.sin(t * wv.ramp + wv.off));
      wv.acc += dt * wv.w * sp;
      wv.dirAcc += dt * wv.spin;
      const cx = wv.k * Math.cos(wv.dirAcc);
      const cy = wv.k * Math.sin(wv.dirAcc);
      const cxA = px[n], cyA = py[n];
      for (let i = 0; i < cols; i++) cxA[i] = cx * bx[i];
      for (let j = 0; j < rows; j++) cyA[j] = cy * by[j] - wv.acc;
    }
    {
      const sp = 1 + 4 * (0.5 + 0.5 * Math.sin(t * BRIGHT.ramp + BRIGHT.off));
      BRIGHT.acc += dt * BRIGHT.w * sp;
      BRIGHT.dirAcc += dt * BRIGHT.spin;
      const cx = BRIGHT.k * Math.cos(BRIGHT.dirAcc);
      const cy = BRIGHT.k * Math.sin(BRIGHT.dirAcc);
      for (let i = 0; i < cols; i++) pxb[i] = cx * bx[i];
      for (let j = 0; j < rows; j++) pyb[j] = cy * by[j] - BRIGHT.acc;
    }

    let level = -1;
    const [px1, py1] = [px[0], py[0]];
    const [px2, py2] = [px[1], py[1]];
    const a1 = WAVES[0].a, a2 = WAVES[1].a;
    for (let j = 0; j < rows; j++) {
      const y0 = by[j];
      const q1 = py1[j], q2 = py2[j], qb = pyb[j];
      for (let i = 0; i < cols; i++) {
        const y = y0 + a1 * Math.sin(px1[i] + q1) + a2 * Math.sin(px2[i] + q2);
        if (y < -DOT || y > h + DOT) continue;

        const wv = 0.5 + 0.5 * Math.sin(pxb[i] + qb);
        const a = 0.20 + 0.55 * wv;          // яркость: 0.20 .. 0.75
        const q = (a * 48) | 0;
        if (q !== level) {
          level = q;
          ctx.globalAlpha = q / 48;
        }
        const s = 1 + 2 * wv;                // размер: 1 .. 3 px, минимум 1
        ctx.fillRect(bx[i] - s / 2, y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
  };

  const schedule = () => {
    if (!raf && !document.hidden && !reduced.matches) {
      raf = requestAnimationFrame(tick);
    }
  };

  // Каждый кадр rAF: нет пропусков и рывков пейсинга.
  const tick = (now) => {
    raf = 0;
    if (!start) start = now;
    cam += (camTarget - cam) * 0.12;
    if (Math.abs(camTarget - cam) < 0.05) cam = camTarget;
    draw((now - start) / 1000);
    schedule();
  };

  const restart = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    camTarget = reduced.matches ? 0 : window.scrollY * PARALLAX;
    cam = camTarget;
    if (reduced.matches) {
      // Статичный кадр: волна замирает, точки остаются.
      if (!start) start = performance.now();
      draw(0);
      return;
    }
    schedule();
  };

  const onResize = () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      layout();
      if (reduced.matches) draw(0);
    });
  };

  addEventListener('resize', onResize, { passive: true });
  addEventListener('orientationchange', onResize, { passive: true });
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', onResize, { passive: true });
  }
  addEventListener('scroll', () => {
    if (reduced.matches) return;
    camTarget = window.scrollY * PARALLAX;
    schedule();
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule();
  });
  reduced.addEventListener('change', restart);

  layout();
  restart();
})();
