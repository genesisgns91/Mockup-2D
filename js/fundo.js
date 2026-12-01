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
        if (desf > .3) g.filter = `blur(${desf}px)`;
        g.drawImage(bg, x - pad, y - pad, w + pad * 2, h + pad * 2);
        g.filter = 'none';
      }
    }
    if (sombra > 0) {                                          // sombra difusa + sombra de contato: tira o aspecto de "colado"
      const sl = silhueta(cut, W, H);
      g.globalAlpha = sombra * .45; g.filter = `blur(${Math.round(H * .018)}px)`; g.drawImage(sl, Math.round(W * .006), Math.round(H * .014));
      g.globalAlpha = sombra * .35; g.filter = `blur(${Math.max(1, Math.round(H * .004))}px)`; g.drawImage(sl, 0, Math.round(H * .003));
      g.globalAlpha = 1; g.filter = 'none';
    }
    g.drawImage(cut, 0, 0, W, H);
    g.restore();
  }
  return { compor };
})();
