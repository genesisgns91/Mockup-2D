'use strict';
/* Geometria das canecas a partir da máscara da cerâmica (corpo + alça).
   Para cada caneca devolve o formato usado pelo site (js/mugs.js):
     cx, R            centro e raio (meia largura) do corpo
     yTopC, ryT       curva de CIMA da área da arte: no centro (frente) y = yTopC; nas laterais sobe ryT
     yBotC, ryB       curva de BAIXO da área da arte: no centro y = yBotC; nas laterais sobe ryB
     rot              inclinação em graus (gira em volta de (cx, (yTopC+yBotC)/2))
     handle           lado da alça (-1 esquerda, 1 direita); half: metade da arte que fica de frente
   A faixa da arte fica um pouco abaixo da borda e acima do fundo, como nas cenas feitas à mão. */
const MugFit = (() => {
  const MARGEM_TOPO = .006;   // fração da altura: o lábio da borda fica logo acima              // fração da altura do corpo

  function comps(bin, W, H) {                                 // componentes 4-conectados (área e caixa)
    const L = new Int32Array(W * H), q = new Int32Array(W * H), st = []; let n = 0;
    for (let s = 0; s < L.length; s++) {
      if (!bin[s] || L[s]) continue; n++; let h = 0, t = 0; q[t++] = s; L[s] = n; let area = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      while (h < t) {
        const i = q[h++], x = i % W, y = (i / W) | 0; area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && bin[i - 1] && !L[i - 1]) { L[i - 1] = n; q[t++] = i - 1; } if (x < W - 1 && bin[i + 1] && !L[i + 1]) { L[i + 1] = n; q[t++] = i + 1; }
        if (y > 0 && bin[i - W] && !L[i - W]) { L[i - W] = n; q[t++] = i - W; } if (y < H - 1 && bin[i + W] && !L[i + W]) { L[i + W] = n; q[t++] = i + W; }
      }
      st.push({ id: n, area, x0, y0, x1, y1 });
    }
    return { L, st };
  }
  const reta = (pts) => {                                     // mínimos quadrados x = a*y + b
    let n = 0, sy = 0, sx = 0, syy = 0, sxy = 0; for (const [x, y] of pts) { n++; sy += y; sx += x; syy += y * y; sxy += x * y; }
    const d = n * syy - sy * sy; if (n < 5 || Math.abs(d) < 1e-6) return null; const a = (n * sxy - sy * sx) / d; return { a, b: (sx - a * sy) / n };
  };
  const mediana = (v) => { if (!v.length) return 0; const s = v.slice().sort((p, q) => p - q); return s[s.length >> 1]; };

  /* mede uma caneca num quadro "endireitado" (já sem inclinação) */
  function medir(get, w, h) {
    const cnt = new Int32Array(w), top = new Int32Array(w).fill(-1), bot = new Int32Array(w).fill(-1);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (get(x, y)) { cnt[x]++; if (top[x] < 0) top[x] = y; bot[x] = y; }
    let mx = 0; for (const c of cnt) if (c > mx) mx = c; if (!mx) return null;
    // corpo = maior trecho contínuo de colunas "altas" (a alça tem buraco no meio, então as colunas dela são baixas)
    let best = [0, -1], a = -1;
    for (let x = 0; x <= w; x++) { const alto = x < w && cnt[x] >= mx * .62; if (alto && a < 0) a = x; if (!alto && a >= 0) { if (x - 1 - a > best[1] - best[0]) best = [a, x - 1]; a = -1; } }
    const [bx0, bx1] = best; if (bx1 - bx0 < 8) return null;
    const cx = (bx0 + bx1) / 2, R = (bx1 - bx0) / 2;
    let esq = 0, dir = 0; for (let x = 0; x < bx0; x++) esq += cnt[x]; for (let x = bx1 + 1; x < w; x++) dir += cnt[x];
    let corpo = 0; for (let x = bx0; x <= bx1; x++) corpo += cnt[x];
    // quase nada de máscara fora do corpo: caneca de frente, com a alça escondida atrás (handle 0)
    const handle = Math.max(esq, dir) < corpo * .035 ? 0 : dir >= esq ? 1 : -1;
    /* borda e base: elipses ajustadas por mínimos quadrados em todas as colunas do corpo (|s| ≤ 0,85).
       Topo da máscara = metade de TRÁS da borda: y = yc − ry·√(1−s²) → a frente da borda fica em yc + ry.
       Base da máscara = frente do fundo:          y = yb + ryB·√(1−s²).  (calibrado nas cenas ajustadas à mão) */
    const ajusta = (arr) => {                                 // y = a + c·√(1−s²), robusto: descarta colunas com vazamento
      const P = [];
      for (let x = Math.ceil(cx - .85 * R); x <= Math.floor(cx + .85 * R); x++) if (x >= 0 && x < w && arr[x] >= 0) { const s = (x - cx) / R; P.push([Math.sqrt(1 - s * s), arr[x]]); }
      let use = P, f = null;
      for (let it = 0; it < 6; it++) {
        let n = 0, sq = 0, sy = 0, sqq = 0, sqy = 0;
        for (const [q, y] of use) { n++; sq += q; sy += y; sqq += q * q; sqy += q * y; }
        const d = n * sqq - sq * sq; if (n < 6 || Math.abs(d) < 1e-9) return f;
        const c = (n * sqy - sq * sy) / d; f = { a: (sy - c * sq) / n, c };
        const res = P.map(([q, y]) => Math.abs(y - f.a - f.c * q)), mad = mediana(res) || .5, lim = Math.max(2, 3 * mad);
        const nova = P.filter((_, k) => res[k] <= lim); if (nova.length === use.length) break; use = nova;
      }
      return f;
    };
    const tp = ajusta(top), bt = ajusta(bot); if (!tp || !bt) return null;
    // topo da máscara: borda de TRÁS (caneca vazia, c < 0) ou já a borda da FRENTE (caneca com café, c > 0)
    const ryBorda = Math.abs(tp.c), frenteBorda = tp.a + ryBorda;
    const ryFundo = Math.max(0, bt.c), frenteBase = bt.a + ryFundo;
    const alt = Math.max(20, frenteBase - frenteBorda);
    // a arte começa logo abaixo do lábio da borda e vai até a base; laterais e base com 1,5 px de folga
    // (o site recorta a arte pela máscara do produto, então a folga nunca vaza para o fundo)
    const ryT = ryBorda, yTopC = frenteBorda + alt * MARGEM_TOPO;
    const ryB = ryFundo, yBotC = frenteBase + 1.5;
    return { cx, R: R + 1.5, yTopC, ryT, yBotC, ryB, handle, half: handle > 0 ? 1 : 0 };
  }

  /* alpha: Uint8Array (0-255) da máscara da cerâmica; n: quantas canecas esperar (0 = todas as que achar) */
  function calcular(alpha, W, H, n = 0) {
    const bin = new Uint8Array(W * H); for (let i = 0; i < bin.length; i++) bin[i] = alpha[i] > 127 ? 1 : 0;
    const { L, st } = comps(bin, W, H);
    let cand = st.filter((s) => s.area > W * H * .006).sort((a, b) => b.area - a.area);
    if (n) cand = cand.slice(0, n);
    const out = [];
    for (const s of cand.sort((a, b) => a.x0 - b.x0)) {
      const dentro = (x, y) => x >= 0 && y >= 0 && x < W && y < H && L[(y | 0) * W + (x | 0)] === s.id;
      // inclinação: a lateral do corpo oposta à alça é paralela ao eixo da caneca
      const ini = medir((x, y) => dentro(s.x0 + x, s.y0 + y), s.x1 - s.x0 + 1, s.y1 - s.y0 + 1); if (!ini) continue;
      const lado = -ini.handle, pts = [], hh = s.y1 - s.y0;
      for (let y = s.y0 + Math.round(hh * .25); y < s.y1 - Math.round(hh * .2); y += 2) {
        if (lado < 0) { for (let x = s.x0; x <= s.x1; x++) if (dentro(x, y)) { pts.push([x, y]); break; } }
        else { for (let x = s.x1; x >= s.x0; x--) if (dentro(x, y)) { pts.push([x, y]); break; } }
      }
      const r = reta(pts); let rot = r ? -Math.atan(r.a) * 180 / Math.PI : 0; if (Math.abs(rot) < 1.2 || Math.abs(rot) > 35) rot = 0;
      // endireita em volta do centro da caixa e mede de novo
      const px = (s.x0 + s.x1) / 2, py = (s.y0 + s.y1) / 2, f = rot * Math.PI / 180, c = Math.cos(f), sn = Math.sin(f);
      const ext = Math.ceil(Math.hypot(s.x1 - s.x0, s.y1 - s.y0) / 2) + 4, w = ext * 2, h = ext * 2;
      const get = (x, y) => { const dx = x - ext, dy = y - ext; return dentro(px + dx * c - dy * sn, py + dx * sn + dy * c); };
      const m = rot ? medir(get, w, h) : ini; if (!m) continue;
      let g;
      if (rot) {
        // coordenadas no quadro endireitado → imagem. O site gira em volta de (cx, meio): reposiciona para esse pivô
        const ox = px - ext, oy = py - ext, pc = [m.cx + ox, (m.yTopC + m.yBotC) / 2 + oy];
        const dx = pc[0] - px, dy = pc[1] - py, pi = [px + dx * c - dy * sn, py + dx * sn + dy * c], sx = pi[0] - pc[0], sy = pi[1] - pc[1];
        g = { ...m, cx: m.cx + ox + sx, yTopC: m.yTopC + oy + sy, yBotC: m.yBotC + oy + sy, rot };
      } else g = { ...m, cx: m.cx + s.x0, yTopC: m.yTopC + s.y0, yBotC: m.yBotC + s.y0, rot: 0 };
      for (const k of ['cx', 'R', 'yTopC', 'ryT', 'yBotC', 'ryB']) g[k] = Math.round(g[k] * 10) / 10;
      g.rot = Math.round(g.rot * 100) / 100;
      out.push(g);
    }
    return out;
  }
  return { calcular };
})();
if (typeof module !== 'undefined') module.exports = MugFit;
