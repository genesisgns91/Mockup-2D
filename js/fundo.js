'use strict';
/* Cenário recortado: produto (PNG com transparência) + fundo escolhido (imagem ou cor), com desfoque e sombra.
   Usado pelo site (o cliente escolhe o fundo) e pelo admin (mesmo resultado nos dois). */
const Fundo = (() => {
  const sil = new WeakMap();                                   // silhueta preta do recorte (para a sombra), em cache
  function silhueta(cut, W, H) {
    let c = sil.get(cut);
    if (c && c.width === W) return c;
    c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.drawImage(cut, 0, 0, W, H); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    sil.set(cut, c); return c;
  }
  /* f: {transparente, cor, grad {c1,c2,dir}, img, bx/by/bw (posição e largura do fundo, em px de 1254) ou escala/px/py, desfoque (px em 1254), sombra (0..1)}
     bg: imagem do fundo ou null. Sem fundo (transparente): só o recorte (e a sombra, se houver). */
  function compor(g, W, H, cut, bg, f = {}) {
    const k = W / 1254, desf = (f.desfoque || 0) * k, sombra = f.sombra == null ? .5 : f.sombra;
    g.save(); g.clearRect(0, 0, W, H);
    if (!f.transparente) {
      if (f.grad) {                                            // gradiente: {c1, c2, dir: v | h | d | r}
        const { c1, c2, dir } = f.grad, gr = dir === 'r' ? g.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, Math.hypot(W, H) * .6)
          : g.createLinearGradient(0, 0, dir === 'v' ? 0 : W, dir === 'h' ? 0 : H);
        gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr;
      } else g.fillStyle = f.cor || '#d9d2cb';
      g.fillRect(0, 0, W, H);
      if (bg) {
        const iw = bg.naturalWidth || bg.width, ih = bg.naturalHeight || bg.height;
        let x, y, w, h;
        if (f.bw) { w = f.bw * k; h = w * ih / iw; x = f.bx * k; y = f.by * k; }            // posição livre (caixa de ajuste do admin)
        else { const s = Math.max(W / iw, H / ih) * Math.max(1, f.escala || 1); w = iw * s; h = ih * s; x = (W - w) / 2 + (f.px || 0) * (w - W) / 2; y = (H - h) / 2 + (f.py || 0) * (h - H) / 2; }
        const pad = desf > .3 ? desf * 2 : 0;
        const fonte = temAjuste(f.aj) ? ajustarFundo(bg, f.aj) : bg;   // iluminação, contraste, vibração, equilíbrio de cor, P&B (admin)
        if (desf > .3) g.filter = `blur(${desf}px)`;
        g.drawImage(fonte, x - pad, y - pad, w + pad * 2, h + pad * 2);
        g.filter = 'none';
      }
    }
    const luz = !f.transparente && !f._semLuz && temLuz(f.luz) ? f.luz : null;
    const amostra = luz ? lerFundo(g, W, H, cut) : null;      // fundo já desenhado, antes da sombra
    if (amostra && luz.borda) {                                // fundo desfocado (pequeno) para a luz das bordas
      const q = 4, t = document.createElement('canvas'); t.width = Math.ceil(W / q); t.height = Math.ceil(H / q); const tg = t.getContext('2d');
      tg.filter = `blur(${Math.max(1, Math.round(H * .01 / q))}px)`; tg.drawImage(g.canvas, 0, 0, t.width, t.height); amostra.bgc = t;
    }
    if (sombra > 0) {                                          // sombra difusa + sombra de contato: tira o aspecto de "colado"
      const sl = silhueta(cut, W, H);
      g.globalAlpha = sombra * .45; g.filter = `blur(${Math.round(H * .018)}px)`; g.drawImage(sl, Math.round(W * .006), Math.round(H * .014));
      g.globalAlpha = sombra * .35; g.filter = `blur(${Math.max(1, Math.round(H * .004))}px)`; g.drawImage(sl, 0, Math.round(H * .003));
      g.globalAlpha = 1; g.filter = 'none';
    }
    g.drawImage(luz && amostra ? iluminar(cut, W, H, luz, amostra) : cut, 0, 0, W, H);
    g.restore();
  }

  /* ===== Ajustes da imagem de fundo (feitos no admin, por fundo) =====
     aj: {luz -100..100 (exposição), contraste -100..100, vibracao -100..100 (saturação), temp -100..100 (frio ↔ quente),
          tom -100..100 (verde ↔ magenta), pb true/false (preto e branco)}. Feito pixel a pixel (sem ctx.filter), para sair igual em todos os navegadores. */
  const temAjuste = (a) => !!(a && (a.luz || a.contraste || a.vibracao || a.temp || a.tom || a.pb));
  const cacheAj = new WeakMap();
  function ajustarFundo(bg, a) {
    const chave = [a.luz || 0, a.contraste || 0, a.vibracao || 0, a.temp || 0, a.tom || 0, a.pb ? 1 : 0].join(), velho = cacheAj.get(bg);
    if (velho && velho.k === chave) return velho.c;
    const iw = bg.naturalWidth || bg.width, ih = bg.naturalHeight || bg.height;
    const c = document.createElement('canvas'); c.width = iw; c.height = ih; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bg, 0, 0, iw, ih);
    let id; try { id = x.getImageData(0, 0, iw, ih); } catch (e) { return bg; }   // imagem de outra origem: segue sem ajuste
    const D = id.data, ex = Math.pow(2, (a.luz || 0) / 100), ct = 1 + (a.contraste || 0) / 100, sat = a.pb ? 0 : 1 + (a.vibracao || 0) / 100;
    const t = (a.temp || 0) / 100, tm = (a.tom || 0) / 100;
    const gR = ex * (1 + .16 * t + .06 * tm), gG = ex * (1 - .12 * tm), gB = ex * (1 - .16 * t + .06 * tm);
    for (let j = 0; j < D.length; j += 4) {
      let r = D[j] * gR, g2 = D[j + 1] * gG, b = D[j + 2] * gB;
      if (ct !== 1) { r = (r - 128) * ct + 128; g2 = (g2 - 128) * ct + 128; b = (b - 128) * ct + 128; }
      if (sat !== 1) { const L = .2126 * r + .7152 * g2 + .0722 * b; r = L + (r - L) * sat; g2 = L + (g2 - L) * sat; b = L + (b - L) * sat; }
      D[j] = r < 0 ? 0 : r > 255 ? 255 : r; D[j + 1] = g2 < 0 ? 0 : g2 > 255 ? 255 : g2; D[j + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    x.putImageData(id, 0, 0); cacheAj.set(bg, { k: chave, c }); return c;
  }

  /* ===== Luz do cenário: integra o recorte (foto de estúdio) à luz do fundo =====
     luz: {cor 0..1 (puxa a cor da luz do fundo), exp em stops (-0.6..0.3), dir 0..1 (luz lateral), ang graus (de onde vem a luz),
           borda 0..1 (o fundo "vaza" nas bordas, como numa foto real)}. Nada muda de posição: máscara e arte seguem iguais. */
  const temLuz = (L) => !!(L && (L.cor || L.exp || L.dir || L.borda));
  const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  /* lê o fundo ao redor da modelo: cor média, brilho, de que lado vem a luz e a caixa da modelo (em fração do quadro) */
  function lerFundo(g, W, H, cut) {
    try {
      const S = 64, a = document.createElement('canvas'); a.width = a.height = S; const ag = a.getContext('2d', { willReadFrequently: true });
      ag.drawImage(g.canvas, 0, 0, S, S); const B = ag.getImageData(0, 0, S, S).data;
      ag.clearRect(0, 0, S, S); ag.drawImage(cut, 0, 0, S, S); const C = ag.getImageData(0, 0, S, S).data;
      let x0 = S, y0 = S, x1 = -1, y1 = -1, cr = 0, cg = 0, cb = 0, cn = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const j = (y * S + x) * 4; if (C[j + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; cr += C[j]; cg += C[j + 1]; cb += C[j + 2]; cn++; } }
      if (!cn) return null;
      const mx = (x1 - x0 + 1) * .35, my = (y1 - y0 + 1) * .2, X0 = Math.max(0, Math.floor(x0 - mx)), X1 = Math.min(S - 1, Math.ceil(x1 + mx)), Y0 = Math.max(0, Math.floor(y0 - my)), Y1 = Math.min(S - 1, Math.ceil(y1 + my));
      const ccx = (X0 + X1) / 2, ccy = (Y0 + Y1) / 2, hw = Math.max(1, (X1 - X0) / 2), hh = Math.max(1, (Y1 - Y0) / 2);
      let r = 0, gg = 0, b = 0, n = 0, L = 0, lx = 0, ly = 0;
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const j = (y * S + x) * 4; if (C[j + 3] > 60) continue;      // só o fundo visível, não a modelo
        const l = lum(B[j], B[j + 1], B[j + 2]); r += B[j]; gg += B[j + 1]; b += B[j + 2]; L += l; lx += l * (x - ccx) / hw; ly += l * (y - ccy) / hh; n++;
      }
      if (n < 20) return null;
      r /= n; gg /= n; b /= n; L /= n;
      return { r, g: gg, b, L: L / 255, Lc: lum(cr / cn, cg / cn, cb / cn) / 255, vx: lx / (L * n || 1), vy: ly / (L * n || 1), box: [x0 / S, y0 / S, (x1 + 1) / S, (y1 + 1) / S] };
    } catch (e) { return null; }                               // imagem de outra origem: segue sem ajuste de luz
  }
  /* valores sugeridos a partir do fundo (botão "Igualar luz") */
  function autoLuz(W, H, cut, bg, f) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    compor(c.getContext('2d', { willReadFrequently: true }), W, H, cut, bg, { ...f, sombra: 0, luz: null });
    const s = lerFundo(c.getContext('2d'), W, H, cut); if (!s) return null;
    const v = Math.hypot(s.vx, s.vy), r2 = (x) => Math.round(x * 100) / 100;
    return { cor: .6, exp: r2(cl(.5 * Math.log2(Math.max(.05, s.L) / .5), -.45, .1)), dir: r2(cl(v * 3, 0, .45)), ang: v > .01 ? Math.round((Math.atan2(s.vy, s.vx) * 180 / Math.PI + 360) % 360) : 0, borda: .5 };
  }
  const cache = new WeakMap();                                 // recorte iluminado, por recorte (refaz só se algo mudar)
  function iluminar(cut, W, H, L, s) {
    const chave = [W, H, L.cor, L.exp, L.dir, L.ang, L.borda, s.r | 0, s.g | 0, s.b | 0, Math.round(s.vx * 100), Math.round(s.vy * 100), s.box.map((v) => Math.round(v * 64)).join('.')].join(), velho = cache.get(cut);
    if (velho && velho.k === chave) return velho.c;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(cut, 0, 0, W, H); const id = x.getImageData(0, 0, W, H), D = id.data;
    // cor da luz: cast do fundo (sem mexer no brilho médio) + exposição
    const Lb = Math.max(1, lum(s.r, s.g, s.b)), e = Math.pow(2, L.exp || 0), k = (L.cor || 0) * .5;
    let gr = cl(Math.pow(s.r / Lb, k), .8, 1.25), gg = cl(Math.pow(s.g / Lb, k), .8, 1.25), gb = cl(Math.pow(s.b / Lb, k), .8, 1.25); const n = lum(gr, gg, gb); gr = gr / n * e; gg = gg / n * e; gb = gb / n * e;
    // luz lateral: mais claro do lado de onde vem a luz, mais escuro do outro (dentro da caixa da modelo)
    const a = (L.ang || 0) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), dir = (L.dir || 0) * .4,
      bx0 = s.box[0] * W, by0 = s.box[1] * H, bw = Math.max(1, (s.box[2] - s.box[0]) * W), bh = Math.max(1, (s.box[3] - s.box[1]) * H);
    // luz nas bordas: o fundo desfocado entra um pouco pelas bordas da modelo
    let A2 = null, Bg = null; const bor = (L.borda || 0) * .55;
    if (bor > 0) {
      const R = Math.max(1, Math.round(H * .005)), t = document.createElement('canvas'); t.width = W; t.height = H; const tg = t.getContext('2d', { willReadFrequently: true });
      tg.filter = `blur(${R}px)`; tg.drawImage(cut, 0, 0, W, H); A2 = tg.getImageData(0, 0, W, H).data;
      tg.filter = 'none'; tg.clearRect(0, 0, W, H);
      if (s.bgc) { tg.imageSmoothingQuality = 'high'; tg.drawImage(s.bgc, 0, 0, W, H); Bg = tg.getImageData(0, 0, W, H).data; }
    }
    for (let y = 0, j = 0; y < H; y++) {
      const py = (y - by0) / bh - .5;
      for (let xx = 0; xx < W; xx++, j += 4) {
        const al = D[j + 3]; if (!al) continue;
        let f = 1; if (dir) f = cl(1 + dir * 2 * (((xx - bx0) / bw - .5) * dx + py * dy), .4, 1.6);
        let r = D[j] * gr * f, g2 = D[j + 1] * gg * f, b = D[j + 2] * gb * f;
        if (A2) { const w = cl((al - A2[j + 3]) / 255 * 2, 0, 1) * bor; if (w > 0) { const R0 = Bg ? Bg[j] : s.r, G0 = Bg ? Bg[j + 1] : s.g, B0 = Bg ? Bg[j + 2] : s.b; r += (R0 - r) * w; g2 += (G0 - g2) * w; b += (B0 - b) * w; } }
        D[j] = r > 255 ? 255 : r; D[j + 1] = g2 > 255 ? 255 : g2; D[j + 2] = b > 255 ? 255 : b;
      }
    }
    x.putImageData(id, 0, 0); cache.set(cut, { k: chave, c }); return c;
  }
  return { compor, autoLuz, temLuz, temAjuste };
})();
