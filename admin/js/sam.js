'use strict';
/* Ponte com o Web Worker do SAM. Coordenadas sempre em pixels da imagem do cenário. */
const Sam = (() => {
  const HERE = document.currentScript ? document.currentScript.src : location.href;
  const IH = 684, IW = 1024;
  let wk = null, seq = 0, ready = null, onProgress = () => {};
  const pend = new Map();
  let cur = { key: '', W: 0, H: 0, s: 1 };

  function worker() {
    if (wk) return wk;
    wk = new Worker(new URL('sam-worker.js', HERE));
    wk.onmessage = (e) => {
      const m = e.data;
      if (m.t === 'progress') return onProgress(m.p, m.msg);
      const p = pend.get(m.id ?? 'init');
      if (!p) return;
      pend.delete(m.id ?? 'init');
      m.t === 'error' ? p.ko(new Error(m.msg)) : p.ok(m);
    };
    wk.onerror = (e) => { for (const p of pend.values()) p.ko(new Error(e.message || 'Falha no módulo de IA')); pend.clear(); };
    return wk;
  }
  const call = (msg, tr) => new Promise((ok, ko) => { const id = ++seq; pend.set(id, { ok, ko }); worker().postMessage({ ...msg, id }, tr || []); });

  function init(progress) {
    if (progress) onProgress = progress;
    if (!ready) ready = new Promise((ok, ko) => {
      pend.set('init', { ok, ko });
      worker().postMessage({ t: 'init' });
    }).catch((e) => { ready = null; throw e; });
    return ready;
  }

  /* embeddings guardados no IndexedDB: reabrir um cenário não precisa reprocessar (o passo lento) */
  const db = () => new Promise((ok, ko) => { const r = indexedDB.open('almatie-sam', 1); r.onupgradeneeded = () => r.result.createObjectStore('emb'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function idb(mode, fn) { const d = await db(); return new Promise((ok, ko) => { const t = d.transaction('emb', mode), q = fn(t.objectStore('emb')); t.oncomplete = () => ok(q && q.result); t.onerror = () => ko(t.error); }); }

  /* prepara a imagem (canvas/img) para o codificador: cabe em 1024x684, canto superior esquerdo, RGB 0-255 */
  async function setImage(src, key) {
    await init();
    const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, s = Math.min(IW / W, IH / H);
    cur = { key, W, H, s };
    if (key) {
      try {
        const v = await idb('readonly', (st) => st.get(key));
        if (v && v.length === 256 * 64 * 64) { await call({ t: 'setEmbedding', data: v, key }); return { cached: true }; }
      } catch (e) { /* sem IndexedDB: segue */ }
    }
    const c = document.createElement('canvas'); c.width = IW; c.height = IH;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, IW, IH); g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, Math.round(W * s), Math.round(H * s));
    const d = g.getImageData(0, 0, IW, IH).data, f = new Float32Array(IW * IH * 3);
    // pixels fora da imagem ficam 0 (igual ao preenchimento usado no treino do exportador)
    const w = Math.round(W * s), h = Math.round(H * s);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * IW + x; f[i * 3] = d[i * 4]; f[i * 3 + 1] = d[i * 4 + 1]; f[i * 3 + 2] = d[i * 4 + 2]; }
    const r = await call({ t: 'embed', img: f, key }, [f.buffer]);
    if (key) {
      try { const e = await call({ t: 'getEmbedding' }); await idb('readwrite', (st) => st.put(e.data, key)); } catch (e) { /* cache cheio: ignora */ }
    }
    return r;
  }

  /* points: [[x,y,1|0],…] em pixels da imagem → logits Float32Array(W*H) (positivo = produto) */
  async function segment(points, todas) {
    const { W, H, s } = cur;
    const r = await call({ t: 'decode', todas: !!todas, points: points.map(([x, y, l]) => [x * s, y * s, l]) });
    if (todas) return r.all.map((m) => ({ logits: amostra(m.logits), iou: m.iou }));
    return { logits: amostra(r.logits), iou: r.iou };
  }
  function amostra(L) {
    const { W, H, s } = cur;
    const w = Math.round(W * s), h = Math.round(H * s), out = new Float32Array(W * H);
    // reamostragem bilinear da área útil (w x h dentro de 1024x684) para o tamanho da imagem
    const fx = w / W, fy = h / H;
    for (let y = 0; y < H; y++) {
      let sy = (y + .5) * fy - .5; if (sy < 0) sy = 0; const y0 = Math.min(h - 1, sy | 0), y1 = Math.min(h - 1, y0 + 1), ty = sy - y0;
      for (let x = 0; x < W; x++) {
        let sx = (x + .5) * fx - .5; if (sx < 0) sx = 0; const x0 = Math.min(w - 1, sx | 0), x1 = Math.min(w - 1, x0 + 1), tx = sx - x0;
        const a = L[y0 * IW + x0], b = L[y0 * IW + x1], c = L[y1 * IW + x0], d = L[y1 * IW + x1];
        out[y * W + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      }
    }
    return out;
  }
  return { init, setImage, segment, get size() { return { W: cur.W, H: cur.H }; } };
})();
