'use strict';
/* Operações de máscara (todas em arrays do tamanho da imagem, W x H).
   "Tecido" = mapa 0..1 de quanto cada pixel se parece com o produto branco (mesmo tom do branco medido no cenário,
   luz entre sombra profunda e reflexo estourado). É ele que guia a IA a completar a máscara até as bordas. */
const MaskOps = (() => {
  const sm = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

  /* ---------- morfologia por distância (chamfer 3-4) ---------- */
  function dist(bin, W, H, maxd = 1e9) {        // distância (px) até o pixel "ligado" mais próximo
    const d = new Float32Array(W * H), INF = 1e9;
    for (let i = 0; i < d.length; i++) d[i] = bin[i] ? 0 : INF;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let v = d[i]; if (v === 0) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + 3);
      if (y > 0) { v = Math.min(v, d[i - W] + 3); if (x > 0) v = Math.min(v, d[i - W - 1] + 4); if (x < W - 1) v = Math.min(v, d[i - W + 1] + 4); }
      d[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x; let v = d[i]; if (v === 0) continue;
      if (x < W - 1) v = Math.min(v, d[i + 1] + 3);
      if (y < H - 1) { v = Math.min(v, d[i + W] + 3); if (x < W - 1) v = Math.min(v, d[i + W + 1] + 4); if (x > 0) v = Math.min(v, d[i + W - 1] + 4); }
      d[i] = v;
    }
    for (let i = 0; i < d.length; i++) d[i] /= 3;
    return d;
  }
  const dilate = (bin, W, H, r) => { const d = dist(bin, W, H), o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = d[i] <= r ? 1 : 0; return o; };
  const erode = (bin, W, H, r) => { const inv = new Uint8Array(W * H); for (let i = 0; i < inv.length; i++) inv[i] = bin[i] ? 0 : 1; const d = dist(inv, W, H), o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = d[i] > r ? 1 : 0; return o; };

  /* ---------- componentes conectados (4-vizinhança) ---------- */
  function comps(bin, W, H) {
    const L = new Int32Array(W * H), st = [], q = new Int32Array(W * H); let n = 0;
    for (let s = 0; s < L.length; s++) {
      if (!bin[s] || L[s]) continue;
      n++; let h = 0, t = 0; q[t++] = s; L[s] = n;
      let area = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, border = false;
      while (h < t) {
        const i = q[h++], x = i % W, y = (i / W) | 0; area++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border = true;
        if (x > 0 && bin[i - 1] && !L[i - 1]) { L[i - 1] = n; q[t++] = i - 1; }
        if (x < W - 1 && bin[i + 1] && !L[i + 1]) { L[i + 1] = n; q[t++] = i + 1; }
        if (y > 0 && bin[i - W] && !L[i - W]) { L[i - W] = n; q[t++] = i - W; }
        if (y < H - 1 && bin[i + W] && !L[i + W]) { L[i + W] = n; q[t++] = i + W; }
      }
      st.push({ id: n, area, x0, y0, x1, y1, border });
    }
    return { L, st };
  }
  /* ponto mais "de dentro" de um componente (máximo da distância à borda) */
  function interior(L, id, b, W) {
    const w = b.x1 - b.x0 + 3, h = b.y1 - b.y0 + 3, inv = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = b.x0 + x - 1, Y = b.y0 + y - 1;
      inv[y * w + x] = (X < b.x0 || Y < b.y0 || X > b.x1 || Y > b.y1 || L[Y * W + X] !== id) ? 1 : 0;
    }
    const d = dist(inv, w, h); let k = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[k]) k = i;
    return [b.x0 + (k % w) - 1, b.y0 + ((k / w) | 0) - 1, d[k]];
  }

  /* soma numa janela (2r+1)² de um array RGBA intercalado (separável) */
  function sum4(A, W, H, r) {
    const T = new Float32Array(A.length), O = new Float32Array(A.length);
    for (let y = 0; y < H; y++) { const o = y * W * 4; for (let c = 0; c < 4; c++) { let s = 0; for (let x = 0; x <= r && x < W; x++) s += A[o + x * 4 + c];
      for (let x = 0; x < W; x++) { T[o + x * 4 + c] = s; const a = x + r + 1, b = x - r; if (a < W) s += A[o + a * 4 + c]; if (b >= 0) s -= A[o + b * 4 + c]; } } }
    for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) { let s = 0; for (let y = 0; y <= r && y < H; y++) s += T[(y * W + x) * 4 + c];
      for (let y = 0; y < H; y++) { O[(y * W + x) * 4 + c] = s; const a = y + r + 1, b = y - r; if (a < H) s += T[(a * W + x) * 4 + c]; if (b >= 0) s -= T[(b * W + x) * 4 + c]; } }
    return O;
  }
  /* ---------- filtros ---------- */
  function box(a, W, H, r) {                     // média móvel separável (bordas replicadas)
    if (r < 1) return Float32Array.from(a);
    const t = new Float32Array(W * H), o = new Float32Array(W * H), n = 2 * r + 1;
    for (let y = 0; y < H; y++) { const o0 = y * W; let s = 0; for (let x = -r; x <= r; x++) s += a[o0 + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { t[o0 + x] = s / n; s += a[o0 + Math.min(W - 1, x + r + 1)] - a[o0 + Math.max(0, x - r)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { o[y * W + x] = s / n; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
    return o;
  }
  /* filtro guiado (He et al.): transfere o contorno da foto para a máscara → borda suave colada no tecido */
  function guided(I, p, W, H, r, eps) {
    const N = W * H, Ip = new Float32Array(N), II = new Float32Array(N);
    for (let i = 0; i < N; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
    const mI = box(I, W, H, r), mp = box(p, W, H, r), mIp = box(Ip, W, H, r), mII = box(II, W, H, r), a = new Float32Array(N), b = new Float32Array(N);
    for (let i = 0; i < N; i++) { const v = mII[i] - mI[i] * mI[i]; a[i] = (mIp[i] - mI[i] * mp[i]) / (v + eps); b[i] = mp[i] - a[i] * mI[i]; }
    const ma = box(a, W, H, r), mb = box(b, W, H, r), q = new Float32Array(N);
    for (let i = 0; i < N; i++) q[i] = ma[i] * I[i] + mb[i];
    return q;
  }

  /* ---------- mapa de "tecido" ---------- */
  function fabric(D, W, H, ref) {                  // ref: Uint8Array 0/1 com pixels seguramente do produto
    const N = W * H, Ls = [];
    for (let i = 0; i < N; i += 3) if (ref[i]) Ls.push(.2126 * D[i * 4] + .7152 * D[i * 4 + 1] + .0722 * D[i * 4 + 2]);
    if (Ls.length < 50) return null;
    Ls.sort((a, b) => a - b);
    const lo = Ls[Math.floor(Ls.length * .6)], up = Ls[Math.floor(Ls.length * .97)];
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < N; i += 3) if (ref[i]) { const L = .2126 * D[i * 4] + .7152 * D[i * 4 + 1] + .0722 * D[i * 4 + 2]; if (L >= lo && L <= up) { r += D[i * 4]; g += D[i * 4 + 1]; b += D[i * 4 + 2]; n++; } }
    r /= n; g /= n; b /= n;
    const Fl = Math.max(30, .2126 * r + .7152 * g + .0722 * b), cr = [r / Fl, g / Fl, b / Fl];
    const F = new Float32Array(N), C = new Float32Array(N), Lf = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const R = D[i * 4], G = D[i * 4 + 1], B = D[i * 4 + 2], L = .2126 * R + .7152 * G + .0722 * B, l = Math.max(L, 6);
      const dc = Math.abs(R / l - cr[0]) + Math.abs(G / l - cr[1]) + Math.abs(B / l - cr[2]);
      const lf = L / Fl, c = 1 - sm(.07, .2, dc * Math.min(1, l / 40));   // em pixels muito escuros a cor é ruído
      C[i] = c; Lf[i] = lf;
      F[i] = c * sm(.1, .27, lf) * (1 - sm(1.45, 1.9, lf));
    }
    return { F: box(F, W, H, 1), C, Lf, white: [r, g, b], Fl };
  }

  const meanOver = (A, bin) => { let s = 0, n = 0; for (let i = 0; i < A.length; i++) if (bin[i]) { s += A[i]; n++; } return n ? s / n : 0; };
  const count = (bin) => { let n = 0; for (let i = 0; i < bin.length; i++) if (bin[i]) n++; return n; };
  const toBin = (logits) => { const o = new Uint8Array(logits.length); for (let i = 0; i < o.length; i++) o[i] = logits[i] > 0 ? 1 : 0; return o; };

  /* acabamento: ilhas, buracos, avanço até a margem real e borda suave */
  function finish(M0, D, W, H, fab, o = {}) {
    const N = W * H, alcance = o.alcance ?? 3, suav = o.suavidade ?? 3, keep = o.produtos || 1;
    let M = Uint8Array.from(M0);
    // 1) só os maiores pedaços (o produto); farelos soltos saem
    let c = comps(M, W, H); const big = c.st.slice().sort((a, b) => b.area - a.area);
    // (pedaços separados do mesmo produto — ex.: manga do outro lado da alça da bolsa — ficam; só farelos saem)
    if (big.length) { const lim = Math.max(big[0].area * .015, N * .0003), ok = new Set(big.filter((s, i) => i < keep || s.area > lim).slice(0, keep + 8).map((s) => s.id)); for (let i = 0; i < N; i++) M[i] = ok.has(c.L[i]) ? 1 : 0; }
    // 2) buracos internos que parecem tecido (sombra de dobra, costura) são preenchidos; mão/objeto na frente fica
    const inv = new Uint8Array(N); for (let i = 0; i < N; i++) inv[i] = M[i] ? 0 : 1;
    c = comps(inv, W, H);
    for (const s of c.st) {
      if (s.border || s.area > N * .03) continue;
      let f = 0; for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) { const i = y * W + x; if (c.L[i] === s.id) f += fab ? fab.F[i] : 1; }
      if (!fab || f / s.area > .3 || s.area < 60) for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) { const i = y * W + x; if (c.L[i] === s.id) M[i] = 1; }
    }
    // 3) avança pixel a pixel sobre a borda enquanto ainda for tecido (preenche até a margem)
    if (fab) for (let k = 0; k < alcance; k++) {
      const add = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x; if (M[i]) continue;
        if ((M[i - 1] || M[i + 1] || M[i - W] || M[i + W]) && fab.F[i] > .42) add.push(i);
      }
      if (!add.length) break; for (const i of add) M[i] = 1;
    }
    // 3b) contorno sem degraus: a IA entrega a máscara em baixa resolução (degraus de ~4 px); suaviza a linha do contorno
    { const sm1 = box(box(Float32Array.from(M), W, H, 2), W, H, 2); for (let i = 0; i < N; i++) M[i] = sm1[i] > .5 ? 1 : 0; }
    // 4) acabamento da borda (matting): em cada pixel da faixa da borda, a cor é uma mistura do tecido (vizinhos de
    //    dentro) com o que está atrás (vizinhos de fora). A fração de tecido = cobertura real do pixel → borda limpa,
    //    sem serrilhado nem filete. Onde tecido e fundo têm cor parecida, usa o filtro guiado (contorno da foto).
    const I = new Float32Array(N), p = new Float32Array(N);
    for (let i = 0; i < N; i++) { I[i] = (.2126 * D[i * 4] + .7152 * D[i * 4 + 1] + .0722 * D[i * 4 + 2]) / 255; p[i] = M[i]; }
    const q = guided(I, p, W, H, Math.max(1, suav), 6e-4);
    const rb = 1 + Math.round(suav * .7), inner = erode(M, W, H, rb), outer = dilate(M, W, H, rb), A = new Float32Array(N);
    const Sin = new Float32Array(N * 4), Sout = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const j = i * 4;
      if (inner[i]) { Sin[j] = D[j]; Sin[j + 1] = D[j + 1]; Sin[j + 2] = D[j + 2]; Sin[j + 3] = 1; }
      else if (!outer[i]) { Sout[j] = D[j]; Sout[j + 1] = D[j + 1]; Sout[j + 2] = D[j + 2]; Sout[j + 3] = 1; }
    }
    const R = rb + 5, Fi = sum4(Sin, W, H, R), Bo = sum4(Sout, W, H, R), dOut = dist(M, W, H);
    // onde produto e fundo quase não se distinguem (ex.: camiseta branca contra céu claro), a borda é estendida ~1,5 px:
    // um filete claro sobrando aparece muito mais que 1 px de cor a mais sobre um fundo claro
    const baixa = (i, qg) => Math.max(qg, M[i] ? 1 : Math.min(1, Math.max(0, 1 - (dOut[i] - .5) / 2)));
    for (let i = 0; i < N; i++) {
      if (inner[i]) { A[i] = 1; continue; }
      if (!outer[i]) { A[i] = 0; continue; }
      const j = i * 4, qg = Math.min(1, Math.max(0, (q[i] - .5) * 1.5 + .5));
      if (Fi[j + 3] < .5 || Bo[j + 3] < .5) { A[i] = baixa(i, qg); continue; }
      const fr = Fi[j] / Fi[j + 3], fg = Fi[j + 1] / Fi[j + 3], fb = Fi[j + 2] / Fi[j + 3], br = Bo[j] / Bo[j + 3], bg = Bo[j + 1] / Bo[j + 3], bb = Bo[j + 2] / Bo[j + 3];
      const dr = fr - br, dg = fg - bg, db = fb - bb, den = dr * dr + dg * dg + db * db;
      if (den < 900) { A[i] = baixa(i, qg); continue; }        // pouco contraste
      const a = ((D[j] - br) * dr + (D[j + 1] - bg) * dg + (D[j + 2] - bb) * db) / den;
      const am = Math.min(1, Math.max(0, a)), w = Math.min(1, (den - 900) / 2700);   // mistura suave entre os dois métodos
      A[i] = am * w + baixa(i, qg) * (1 - w);
    }
    // limpeza fina só na faixa: tira o pontilhado sem arredondar o contorno
    const As = box(A, W, H, 1), out = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = inner[i] || !outer[i] ? A[i] : A[i] * .5 + As[i] * .5; out[i] = Math.round(Math.min(1, Math.max(0, v)) * 255); }
    const A8 = out;
    return { alpha: A8, bin: M };
  }

  /* relatório de qualidade + mapa de dúvidas (onde a IA pode ter errado) */
  function review(bin, fab, W, H) {
    const N = W * H, doubt = new Uint8Array(N); if (!fab) return { doubt, faltando: 0, sobrando: 0 };
    const near = dilate(bin, W, H, 10); let falta = 0, sobra = 0, area = 0;
    for (let i = 0; i < N; i++) {
      if (bin[i]) { area++; if (fab.C[i] < .25 && fab.Lf[i] > .2) { doubt[i] = 2; sobra++; } }
      else if (near[i] && fab.F[i] > .7) { doubt[i] = 1; falta++; }
    }
    // pontinhos isolados não contam como dúvida
    const c = comps(doubt, W, H); for (const s of c.st) if (s.area < 120) for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) { const i = y * W + x; if (c.L[i] === s.id) { if (doubt[i] === 1) falta--; else sobra--; doubt[i] = 0; } }
    return { doubt, faltando: area ? falta / area : 0, sobrando: area ? sobra / area : 0 };
  }

  return { sm, dist, dilate, erode, comps, interior, box, guided, fabric, finish, review, meanOver, count, toBin };
})();
