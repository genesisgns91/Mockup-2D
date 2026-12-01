'use strict';
/* Máscara automática: reconhece o produto, escolhe sozinha os pontos para a IA (SAM),
   confere o resultado contra o mapa de tecido e corrige (acrescenta o que faltou, tira o que sobrou)
   até estabilizar. Depois completa a borda até a margem real e suaviza. */
const AutoMask = (() => {
  const O = MaskOps;

  /* região-semente: onde com certeza está o produto */
  function seedRef(D, W, H, hint) {
    const ref = new Uint8Array(W * H), put = (cx, cy, r) => { for (let y = Math.max(0, cy - r); y < Math.min(H, cy + r); y++) for (let x = Math.max(0, cx - r); x < Math.min(W, cx + r); x++) ref[y * W + x] = 1; };
    if (hint && hint.zona) {
      const [zx, zy, zw, zh] = hint.zona, r = Math.round(Math.min(zw * W, zh * H) * .18);
      if (hint.produtos === 2) { put(Math.round((zx + zw * .25) * W), Math.round((zy + zh / 2) * H), r >> 1); put(Math.round((zx + zw * .75) * W), Math.round((zy + zh / 2) * H), r >> 1); }
      else put(Math.round((zx + zw / 2) * W), Math.round((zy + zh / 2) * H), r);
      return ref;
    }
    if (hint && hint.mugs) {
      for (const m of hint.mugs) put(Math.round(m.cx), Math.round((m.yTopC + m.yBotC) / 2), Math.round(m.R * .3));
      return ref;
    }
    if (hint && hint.pontos && hint.pontos.length) { for (const [x, y] of hint.pontos) put(Math.round(x), Math.round(y), 18); return ref; }
    // sem dica: a maior área clara e neutra perto do centro
    const N = W * H, Ls = new Float32Array(N), cand = new Uint8Array(N);
    for (let i = 0; i < N; i++) Ls[i] = .2126 * D[i * 4] + .7152 * D[i * 4 + 1] + .0722 * D[i * 4 + 2];
    const s = Float32Array.from(Ls).sort(), p60 = s[Math.floor(N * .6)];
    for (let i = 0; i < N; i++) { const r = D[i * 4], g = D[i * 4 + 1], b = D[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); cand[i] = Ls[i] >= p60 && (mx - mn) / (mx + 1) < .12 && (!hint || !hint.alpha || hint.alpha[i]) ? 1 : 0; }
    const c = O.comps(O.erode(cand, W, H, 3), W, H);
    const nota = (st) => { const cx = (st.x0 + st.x1) / 2 / W - .5, cy = (st.y0 + st.y1) / 2 / H - .5; return st.area * (1 - Math.min(.9, Math.hypot(cx, cy) * (hint && hint.produtos > 1 ? .7 : 1.4))) * (st.border ? .35 : 1); };
    // vários produtos (ex.: duas canecas): as N melhores áreas, desde que cada uma tenha tamanho parecido com a maior
    const ord = c.st.filter((st) => st.area > N * .002).sort((a, b) => nota(b) - nota(a)), n = Math.max(1, (hint && hint.produtos) || 1);
    const esc = ord.slice(0, 1); for (const st of ord.slice(1)) { if (esc.length >= n) break; if (st.area > esc[0].area * .3) esc.push(st); }
    if (!esc.length) { put(W >> 1, H >> 1, Math.round(W * .05)); return ref; }
    for (const best of esc) { const [x, y, d] = O.interior(c.L, best.id, best, W); put(x, y, Math.max(8, Math.min(60, Math.round(d * .7)))); }
    return ref;
  }

  /* pontos positivos espalhados no miolo da região + negativos num anel em volta (fundo/pele mais próximos) */
  function seedPoints(fab, W, H, ref, produtos, perto) {
    const N = W * H, cand = new Uint8Array(N);
    for (let i = 0; i < N; i++) cand[i] = fab.F[i] > .6 && (!perto || perto[i]) ? 1 : 0;
    const opened = O.erode(cand, W, H, 4), c = O.comps(opened, W, H);
    // componentes que tocam a semente
    const hit = new Map(); for (let i = 0; i < N; i++) if (ref[i] && c.L[i]) hit.set(c.L[i], (hit.get(c.L[i]) || 0) + 1);
    let ids = [...hit.keys()].sort((a, b) => c.st[b - 1].area - c.st[a - 1].area).slice(0, Math.max(1, produtos));
    if (!ids.length) { const big = c.st.slice().sort((a, b) => b.area - a.area)[0]; if (!big) return { pos: [], neg: [], S: ref }; ids = [big.id]; }
    const S = new Uint8Array(N); for (let i = 0; i < N; i++) S[i] = ids.includes(c.L[i]) ? 1 : 0;
    const pos = [];
    for (const id of ids) {
      const st = c.st[id - 1], w = st.x1 - st.x0 + 3, h = st.y1 - st.y0 + 3, inv = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = st.x0 + x - 1, Y = st.y0 + y - 1; inv[y * w + x] = (X < st.x0 || Y < st.y0 || X > st.x1 || Y > st.y1 || c.L[Y * W + X] !== id) ? 1 : 0; }
      const d = O.dist(inv, w, h), sep = Math.sqrt(st.area) * .28; let mx = 0; for (const v of d) if (v > mx) mx = v;
      const chosen = [];
      for (let it = 0; it < 6; it++) {
        let k = -1, bv = mx * .22;
        for (let i = 0; i < d.length; i++) { if (d[i] <= bv) continue; const x = i % w, y = (i / w) | 0; if (chosen.every(([a, b]) => Math.hypot(a - x, b - y) > sep)) { bv = d[i]; k = i; } }
        if (k < 0) break; chosen.push([k % w, (k / w) | 0]);
      }
      for (const [x, y] of chosen) pos.push([st.x0 + x - 1, st.y0 + y - 1, 1]);
    }
    // negativos: anel a 14–45 px do produto, onde claramente não é tecido; um por setor
    const near = O.dist(S, W, H); let cx = 0, cy = 0, n = 0; for (let i = 0; i < N; i++) if (S[i]) { cx += i % W; cy += (i / W) | 0; n++; } cx /= n; cy /= n;
    const SEC = 10, best = new Array(SEC).fill(null);
    for (let i = 0; i < N; i += 2) {
      const dd = near[i]; if (dd < 14 || dd > 45 || fab.F[i] > .12) continue;
      const x = i % W, y = (i / W) | 0, a = Math.floor(((Math.atan2(y - cy, x - cx) / Math.PI + 1) / 2) * SEC) % SEC;
      const sc = dd + fab.F[i] * 60; if (!best[a] || sc < best[a][3]) best[a] = [x, y, 0, sc];
    }
    const neg = best.filter(Boolean).map(([x, y]) => [x, y, 0]);
    return { pos, neg, S };
  }

  /* área onde o produto pode estar (dica do cenário). Fora dela nada é acrescentado sozinho. */
  function allowedArea(W, H, hint) {
    if (hint && hint.alpha) return O.dilate(hint.alpha, W, H, 2);       // imagem recortada: o produto está dentro do recorte
    if (hint && hint.mugs) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff';
      for (const m of hint.mugs) {   // corpo (elipses do topo e do fundo) + caixa da alça, girados como no cenário
        const py = (m.yTopC + m.yBotC) / 2, f = (m.rot || 0) * Math.PI / 180, cp = Math.cos(f), sp = Math.sin(f);
        const T = (x, y) => { const dx = x - m.cx, dy = y - py; return [m.cx + dx * cp - dy * sp, py + dx * sp + dy * cp]; };
        const N = 48, pts = [];
        for (let j = 0; j <= N; j++) { const t = -1 + 2 * j / N, k = Math.sqrt(Math.max(0, 1 - t * t)); pts.push(T(m.cx + t * m.R * 1.02, m.yTopC - m.ryT * 1.1 * k)); }
        for (let j = N; j >= 0; j--) { const t = -1 + 2 * j / N, k = Math.sqrt(Math.max(0, 1 - t * t)); pts.push(T(m.cx + t * m.R * 1.02, m.yBotC + m.ryB * k)); }
        g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
        const hd = m.handle || (m.half === 0 ? -1 : 1), a = m.cx + hd * m.R * .7, b = m.cx + hd * m.R * 2.5, box = [T(Math.min(a, b), m.yTopC - m.ryT), T(Math.max(a, b), m.yTopC - m.ryT), T(Math.max(a, b), m.yBotC), T(Math.min(a, b), m.yBotC)];
        g.beginPath(); box.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
      }
      const d = g.getImageData(0, 0, W, H).data, A = new Uint8Array(W * H); for (let i = 0; i < A.length; i++) A[i] = d[i * 4] > 127 ? 1 : 0;
      return O.dilate(A, W, H, 8);
    }
    if (hint && hint.zona) {
      const [zx, zy, zw, zh] = hint.zona, E = hint.tipo === 'ecobag' ? [.8, .8, 9, .8] : [1.1, 1.1, .9, 1.0], A = new Uint8Array(W * H);
      const x0 = Math.max(0, (zx - E[0] * zw) * W), x1 = Math.min(W, (zx + zw + E[1] * zw) * W), y0 = Math.max(0, (zy - E[2] * zh) * H), y1 = Math.min(H, (zy + zh + E[3] * zh) * H);
      for (let y = y0 | 0; y < y1; y++) for (let x = x0 | 0; x < x1; x++) A[y * W + x] = 1; return A;
    }
    return null;
  }
  /* lados da imagem que a máscara toca (o produto pode sair do quadro; um acréscimo só pode tocar esses lados) */
  function sides(M, W, H) {
    const s = { t: 0, b: 0, l: 0, r: 0 };
    for (let x = 0; x < W; x++) { if (M[x]) s.t++; if (M[(H - 1) * W + x]) s.b++; }
    for (let y = 0; y < H; y++) { if (M[y * W]) s.l++; if (M[y * W + W - 1]) s.r++; }
    return s;
  }
  const score = (M, fab) => { let s = 0; for (let i = 0; i < M.length; i++) if (M[i]) s += fab.F[i] > .5 ? 1 : fab.C[i] < .3 ? -2.5 : -.6; return s; };

  /* Os pontos têm grupo: [x, y, rótulo, grupo]. Grupo 0 = corpo principal; 1, 2… = partes separadas do mesmo
     produto (ex.: manga atrás da alça da bolsa ou do cabelo); -1 = ponto negativo que vale para todos os grupos.
     Cada grupo vira uma segmentação própria e a máscara é a união delas. */
  async function segGroups(points, allow) {
    const gs = [...new Set(points.filter((p) => p[2] === 1).map((p) => p[3] || 0))];
    let U = null;
    for (const g of gs) {
      const pts = points.filter((p) => (p[3] || 0) === g || p[3] === -1).map((p) => [p[0], p[1], p[2]]);
      const M = O.toBin((await Sam.segment(pts)).logits);
      if (!U) U = M; else for (let i = 0; i < U.length; i++) U[i] |= M[i];
    }
    if (U && allow) for (let i = 0; i < U.length; i++) U[i] &= allow[i];
    return U;
  }

  /* processo completo. hint: {zona,tipo,produtos} | {mugs} | {pontos} | null.  o.manual: pontos manuais */
  async function run(img, D, W, H, hint, o = {}, log = () => {}) {
    const produtos = (hint && (hint.produtos || (hint.mugs && hint.mugs.length))) || 1;
    log('Medindo o branco do produto…');
    const ref = seedRef(D, W, H, hint);
    let fab = O.fabric(D, W, H, ref);
    if (!fab) throw new Error('Não encontrei o produto. Marque um ponto nele com a ferramenta "Ponto produto".');
    // os pontos positivos ficam perto da dica (área de impressão / corpo da caneca): nunca na calça, parede ou neve
    let perto = null;
    if (hint && hint.zona) { const [zx, zy, zw, zh] = hint.zona; perto = new Uint8Array(W * H); const x0 = Math.max(0, (zx - zw * .3) * W), x1 = Math.min(W, (zx + zw * 1.3) * W), y0 = Math.max(0, (zy - zh * .25) * H), y1 = Math.min(H, (zy + zh * 1.15) * H); for (let y = y0 | 0; y < y1; y++) for (let x = x0 | 0; x < x1; x++) perto[y * W + x] = 1; }
    else if (hint && (hint.mugs || hint.alpha)) perto = allowedArea(W, H, hint);
    const sp = seedPoints(fab, W, H, ref, produtos, perto);
    const manual = o.manual || [], allow = allowedArea(W, H, hint), clip = hint && (hint.mugs || hint.alpha) ? allow : null;
    log('IA delimitando o produto…');
    // duas tentativas (com e sem pontos negativos automáticos): fica a que melhor bate com o tecido
    let best = null;
    for (const pts of [sp.pos.concat(sp.neg), sp.pos]) {
      const P = pts.map((p) => [p[0], p[1], p[2], 0]);
      if (!P.concat(manual).some((p) => p[2] === 1)) continue;
      const M = await segGroups(P.concat(manual), allow), s = score(M, fab);
      if (!best || s > best.s) best = { P, M, s };
    }
    if (!best) throw new Error('Nenhum ponto do produto encontrado.');
    // refaz o mapa de tecido com a máscara da IA (referência de branco bem mais fiel)
    fab = O.fabric(D, W, H, O.erode(best.M, W, H, 6)) || fab;
    let { P, M } = best, nextG = 1 + Math.max(0, ...manual.map((p) => p[3] || 0));
    const N = W * H, minA = N * .0006, sugestoes = [];
    const avalia = (Mnovo, Mvelho) => {
      let add = 0, addF = 0, lost = 0, fora = 0; const delta = new Uint8Array(N);
      for (let i = 0; i < N; i++) { if (Mnovo[i] && !Mvelho[i]) { add++; addF += fab.F[i]; delta[i] = 1; if (allow && !allow[i]) fora++; } else if (Mvelho[i] && !Mnovo[i]) lost++; }
      const sd = sides(Mvelho, W, H), ds = sides(delta, W, H), novoLado = ['t', 'b', 'l', 'r'].some((k) => ds[k] > 3 && sd[k] < 3);
      return { add, f: add ? addF / add : 0, lost, fora, novoLado };
    };
    for (let round = 0; round < 4; round++) {
      log(`Conferindo e corrigindo (rodada ${round + 1})…`);
      let changed = false;
      // faltou: áreas de tecido perto da máscara que ficaram de fora
      const miss = new Uint8Array(N), ring = O.dilate(M, W, H, 60);
      for (let i = 0; i < N; i++) miss[i] = !M[i] && fab.F[i] > .62 ? 1 : 0;
      let c = O.comps(O.erode(miss, W, H, 2), W, H);
      const cand = c.st.filter((s) => s.area > minA).filter((s) => { for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) { const i = y * W + x; if (c.L[i] === s.id && ring[i]) return true; } return false; }).sort((a, b) => b.area - a.area).slice(0, 4);
      const mArea = count(M);
      for (const s of cand) {
        const [x, y] = O.interior(c.L, s.id, s, W);
        if (allow && !allow[y * W + x]) continue;
        if (M[y * W + x]) continue;                                    // já entrou numa tentativa anterior
        // a) como continuação do corpo principal
        const P2 = P.concat([[x, y, 1, 0]]), M2 = await segGroups(P2.concat(manual), clip), a = avalia(M2, M);
        const seguro = (r) => !r.novoLado && r.fora <= r.add * .15 && r.add <= mArea * .45;
        if (a.add > minA * .5 && a.f > .68 && a.lost < mArea * .03 && seguro(a)) { P = P2; M = M2; changed = true; continue; }
        // b) como parte separada (manga atrás da alça, pedaço entre os dedos…)
        const Mp = await segGroups([[x, y, 1, 0]], clip), U = Uint8Array.from(M); for (let i = 0; i < N; i++) U[i] |= Mp[i];
        const b = avalia(U, M);
        if (b.add > minA * .5 && b.f > .7 && seguro(b)) { P = P.concat([[x, y, 1, nextG++]]); M = U; changed = true; continue; }
        // c) parecido com o produto, mas arriscado: vira SUGESTÃO para aprovar com 1 clique
        const r = (b.f >= a.f ? b : a);
        if (r.add > minA * .5 && r.f > .6) sugestoes.push({ x, y, area: r.add, motivo: r.novoLado ? 'encosta na borda da foto' : r.fora > r.add * .15 ? 'fora da área esperada' : r.add > mArea * .45 ? 'área grande' : 'tom diferente do tecido' });
      }
      // sobrou: pedaços dentro da máscara que não têm a cor do produto (pele, calça, fundo colorido, fundo escuro)
      const extra = new Uint8Array(N); for (let i = 0; i < N; i++) extra[i] = M[i] && ((fab.C[i] < .22 && fab.Lf[i] > .15) || fab.Lf[i] < .1) ? 1 : 0;
      c = O.comps(O.erode(extra, W, H, 3), W, H);
      for (const s of c.st.filter((s) => s.area > minA).sort((a, b) => b.area - a.area).slice(0, 3)) {
        const [x, y] = O.interior(c.L, s.id, s, W), P2 = P.concat([[x, y, 0, -1]]), M2 = await segGroups(P2.concat(manual), clip);
        let rem = 0, remF = 0, add = 0; for (let i = 0; i < N; i++) { if (M[i] && !M2[i]) { rem++; remF += fab.F[i]; } else if (M2[i] && !M[i]) add++; }
        if (rem > minA * .5 && remF / rem < .4 && add < rem * .5) { P = P2; M = M2; changed = true; }
      }
      if (!changed) break;
    }
    // sugestões repetidas (mesmo lugar) ou que já ficaram dentro da máscara saem
    const sug = sugestoes.filter((s, i) => !M[s.y * W + s.x] && sugestoes.findIndex((t) => Math.hypot(t.x - s.x, t.y - s.y) < 40) === i);
    log('Completando até as bordas…');
    const fin = O.finish(M, D, W, H, fab, { alcance: o.alcance, suavidade: o.suavidade, produtos });
    return { ...fin, points: P, fab, sam: M, sugestoes: sug };
  }

  /* recálculo rápido com os pontos atuais (auto + manuais), sem novas rodadas automáticas */
  async function rerun(D, W, H, points, fab, o = {}, hint = null) {
    const M = await segGroups(points, hint && (hint.mugs || hint.alpha) ? allowedArea(W, H, hint) : null);
    return { ...O.finish(M, D, W, H, fab, o), sam: M };
  }
  function count(b) { let n = 0; for (let i = 0; i < b.length; i++) n += b[i]; return n; }
  return { run, rerun };
})();
