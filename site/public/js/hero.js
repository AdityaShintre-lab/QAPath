// Hero: a test run. A grid of test cases passes in a sweeping wave; one
// fails, flashes red, then gets fixed. Loops gently; static with reduced motion.
(() => {
  const cv = document.getElementById("hero-canvas");
  if (!cv) return;
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = cv.getContext("2d");
  const css = (v) => getComputedStyle(root).getPropertyValue(v).trim();
  const G = 9, CYCLE = 9;
  let W = 0, H = 0;
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const cells = [];
  for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) {
    const dx = c - (G - 1) / 2, dy = r - (G - 1) / 2;
    if (Math.hypot(dx, dy) > G / 2 - 0.1) continue; // round silhouette
    cells.push({ r, c, delay: (c + r) * 0.16 + rnd() * 0.25, fail: r === 3 && c === 5 });
  }
  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (reduce) draw(performance.now(), true);
  };
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };
  const t0 = performance.now();
  function draw(now, still) {
    const t = still ? 6 : ((now - t0) / 1000) % CYCLE;
    const accent = css("--accent"), line = css("--line"), card = css("--card"), bad = css("--bad"), onA = css("--on-accent");
    ctx.clearRect(0, 0, W, H);
    const size = Math.min(W, H) * 0.84, cell = size / G, gap = cell * 0.16;
    const ox = (W - size) / 2, oy = (H - size) / 2;
    const fade = still ? 1 : t > CYCLE - 0.8 ? (CYCLE - t) / 0.8 : 1;
    for (const k of cells) {
      const x = ox + k.c * cell + gap / 2, y = oy + k.r * cell + gap / 2, s = cell - gap;
      const p = Math.max(0, Math.min(1, (t - 0.6 - k.delay) / 0.35));
      let state = p > 0 ? "pass" : "idle";
      if (k.fail && p > 0) state = t < 0.6 + k.delay + 1.6 ? "fail" : "pass";
      // base tile
      ctx.globalAlpha = 1; ctx.fillStyle = card; ctx.strokeStyle = line; ctx.lineWidth = 1;
      rr(x, y, s, s, s * 0.26); ctx.fill(); ctx.stroke();
      if (state === "idle") continue;
      const e = 1 - Math.pow(1 - p, 3);
      ctx.globalAlpha = fade;
      ctx.fillStyle = state === "fail" ? bad : accent;
      const inset = (s * (1 - e)) / 2;
      rr(x + inset, y + inset, s - inset * 2, s - inset * 2, s * 0.26); ctx.fill();
      // glyph: check or cross
      ctx.strokeStyle = onA; ctx.lineWidth = Math.max(1.5, s * 0.1); ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.globalAlpha = fade * e;
      ctx.beginPath();
      if (state === "fail") { ctx.moveTo(x + s * .34, y + s * .34); ctx.lineTo(x + s * .66, y + s * .66); ctx.moveTo(x + s * .66, y + s * .34); ctx.lineTo(x + s * .34, y + s * .66); }
      else { ctx.moveTo(x + s * .3, y + s * .52); ctx.lineTo(x + s * .45, y + s * .66); ctx.lineTo(x + s * .7, y + s * .36); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (!still) requestAnimationFrame(draw);
  }
  new ResizeObserver(resize).observe(cv);
  if (reduce) { new MutationObserver(() => draw(0, true)).observe(root, { attributes: true, attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => draw(0, true)); }
  else requestAnimationFrame(draw);
})();
