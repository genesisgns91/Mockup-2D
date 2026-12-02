'use strict';
/* =====================================================================
   ENVELOPE ("Curvas") — área da arte desenhada por curvas com pontos
   ---------------------------------------------------------------------
   Para canecas em perspectiva (vistas de cima, inclinadas, seguradas na
   mão), o cilindro simples não basta: a boca e o fundo têm curvas
   diferentes e as laterais convergem. Aqui a área da arte é definida por:
     • curva de CIMA  (env.top) — pontos [x,y] da esquerda para a direita
     • curva de BAIXO (env.bot) — idem
     • laterais retas ligando as pontas das duas curvas
   As curvas passam suavemente pelos pontos (spline Catmull-Rom).
   A arte é enrolada de forma realista: a coluna da arte em ângulo θ cai
   na posição sen(θ) entre as laterais (a arte "comprime" perto das bordas,
   como numa caneca de verdade) e, em altura, vai de uma curva à outra.
   Usado pelo site (js/mugs.js) e pela prévia do admin (admin/js/editor.js).
   ===================================================================== */
const Envelope = (() => {
  /* curva suave passando pelos nós (amostrada) */
  function curve(P, per = 24) {
    const n = P.length, out = [];
    if (n < 2) return P.slice();
    const get = (i) => (i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i]);
    for (let i = 0; i < n - 1; i++) {
      const p0 = get(i - 1), p1 = P[i], p2 = P[i + 1], p3 = get(i + 2);
      for (let k = 0; k < per; k++) {
        const t = k / per, t2 = t * t, t3 = t2 * t, c = (a, b, cc, d) => .5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
        out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(P[n - 1].slice());
    return out;
  }
  /* parâmetro de cada ponto = posição projetada na corda (0 na ponta esquerda, 1 na direita) */
  function byChord(pts) {
    const a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
    const p = pts.map((q) => ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2);
    for (let i = 1; i < p.length; i++) p[i] = Math.max(p[i], p[i - 1] + 1e-9);
    return { pts, p };
  }
  function at(c, t) {
    const p = c.p, n = p.length; if (t <= p[0]) return c.pts[0]; if (t >= p[n - 1]) return c.pts[n - 1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p[mid] <= t) lo = mid; else hi = mid; }
    const f = (t - p[lo]) / (p[hi] - p[lo]), A = c.pts[lo], B = c.pts[hi];
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
  }
  /* colunas da arte: ângulo θ (de th0 a th1) → ponto na curva de cima e na de baixo.
     ext: quantos px a arte passa da lateral do lado SEM alça (a máscara do produto recorta o excesso) */
  function columns(env, th0, th1, nu = 96, ext = { l: 0, r: 0 }) {
    const T = byChord(curve(env.top)), B = byChord(curve(env.bot)), s0 = Math.sin(th0), s1 = Math.sin(th1), cols = [];
    for (let i = 0; i <= nu; i++) {
      const th = th0 + (th1 - th0) * i / nu, t = env.plano ? i / nu : (Math.sin(th) - s0) / (s1 - s0 || 1);
      cols.push({ th, a: at(T, t), b: at(B, t) });
    }
    const pad = (c, d, e) => { if (!e) return null; const ax = c.a[0] - d.a[0], ay = c.a[1] - d.a[1], bx = c.b[0] - d.b[0], by = c.b[1] - d.b[1], la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; return { th: c.th, a: [c.a[0] + ax / la * e, c.a[1] + ay / la * e], b: [c.b[0] + bx / lb * e, c.b[1] + by / lb * e] }; };
    const L = pad(cols[0], cols[1], ext.l), R = pad(cols[cols.length - 1], cols[cols.length - 2], ext.r);
    if (L) cols.unshift(L); if (R) cols.push(R);
    return cols;
  }
  /* mapa por amostra: para cada sub-pixel (f por pixel) guarda θ e v (0 = curva de cima, 1 = de baixo) */
  function map(env, th0, th1, f, W, H, ext, nv = 16) {
    const cols = columns(env, th0, th1, 96, ext);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const c of cols) for (const q of [c.a, c.b]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    x0 = Math.max(0, Math.floor(x0) - 1); y0 = Math.max(0, Math.floor(y0) - 1); x1 = Math.min(W - 1, Math.ceil(x1) + 1); y1 = Math.min(H - 1, Math.ceil(y1) + 1);
    const w = Math.max(1, (x1 - x0 + 1) * f), h = Math.max(1, (y1 - y0 + 1) * f), TH = new Float32Array(w * h).fill(NaN), V = new Float32Array(w * h);
    const P = (c, v) => [((c.a[0] + (c.b[0] - c.a[0]) * v) - x0) * f - .5, ((c.a[1] + (c.b[1] - c.a[1]) * v) - y0) * f - .5];
    const tri = (A, B, C, ta, tb, tc, va, vb, vc) => {
      const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(d) < 1e-9) return;
      const bx0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), bx1 = Math.min(w - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const by0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), by1 = Math.min(h - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
        const l1 = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / d, l2 = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const q = y * w + x; TH[q] = l1 * ta + l2 * tb + l3 * tc; V[q] = l1 * va + l2 * vb + l3 * vc;
      }
    };
    for (let i = 0; i < cols.length - 1; i++) {
      const c0 = cols[i], c1 = cols[i + 1];
      for (let j = 0; j < nv; j++) {
        const v0 = j / nv, v1 = (j + 1) / nv, A = P(c0, v0), B = P(c1, v0), C = P(c1, v1), D = P(c0, v1);
        tri(A, B, C, c0.th, c1.th, c1.th, v0, v0, v1); tri(A, C, D, c0.th, c1.th, c0.th, v0, v1, v1);
      }
    }
    return { x0, y0, w, h, f, TH, V, idx(xs, ys) { const X = ((xs - x0) * f) | 0, Y = ((ys - y0) * f) | 0; return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : Y * w + X; } };
  }
  /* cilindro → curvas: n pontos em cada curva, cobrindo o arco impresso (th0..th1) */
  function fromCylinder(m, th0, th1, n = 7) {
    const f = (m.rot || 0) * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), px = m.cx, py = (m.yTopC + m.yBotC) / 2;
    const img = (xu, yu) => { const dx = xu - px, dy = yu - py; return [Math.round((px + dx * c - dy * s) * 10) / 10, Math.round((py + dx * s + dy * c) * 10) / 10]; };
    const top = [], bot = [];
    for (let i = 0; i < n; i++) {                              // pontos igualmente espaçados em ângulo: mais densos perto das laterais, onde a curva muda mais
      const sn = Math.sin(th0 + (th1 - th0) * i / (n - 1)), k = Math.sqrt(Math.max(0, 1 - sn * sn));
      top.push(img(m.cx + sn * m.R, m.yTopC - m.ryT * (1 - k))); bot.push(img(m.cx + sn * m.R, m.yBotC - m.ryB * (1 - k)));
    }
    return { top, bot };
  }
  /* arco impresso, pelo lado da alça (-1 esquerda, 1 direita, 0 atrás) e a faixa branca junto à alça (rad) */
  const arco = (hnd, gap) => [hnd < 0 ? -(Math.PI / 2 - gap) : -Math.PI / 2, hnd > 0 ? Math.PI / 2 - gap : Math.PI / 2];
  return { curve, byChord, at, columns, map, fromCylinder, arco };
})();
if (typeof module !== 'undefined') module.exports = Envelope;
