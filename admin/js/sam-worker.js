'use strict';
/* Segment Anything (SAM ViT-B, quantizado) rodando no navegador, fora da tela principal (Web Worker).
   O modelo é baixado uma única vez e fica guardado no cache do navegador (Cache Storage).
   Mensagens:  {t:'init'} → {t:'progress',p,msg} … {t:'ready'}
               {t:'embed',id,img:Float32Array(684*1024*3),key} → {t:'embedded',id}
               {t:'decode',id,points:[[x,y,label],…],mask?:Float32Array(256*256)} → {t:'mask',id,logits:Float32Array(684*1024),low,iou} */
importScripts('../vendor/ort.wasm.min.js');
const BASE = new URL('../', self.location.href).href;          // admin/
ort.env.wasm.wasmPaths = BASE + 'vendor/';
ort.env.wasm.numThreads = (self.crossOriginIsolated && navigator.hardwareConcurrency) ? Math.min(4, navigator.hardwareConcurrency) : 1;
const CACHE = 'almatie-sam-v2';
/* o modelo vai em partes de até 23 MB (o envio pelo site do GitHub aceita no máximo 25 MB por arquivo) */
const ENC = [0, 1, 2, 3, 4].map((i) => 'modelos/sam-encoder.onnx.part' + i);
const DEC = 'modelos/sam-decoder.onnx';
const IH = 684, IW = 1024;
let enc = null, dec = null, emb = null, embKey = '';
const post = (m, tr) => self.postMessage(m, tr || []);

async function baixar(url, peso, base) {                       // fetch com progresso + cache permanente
  const full = BASE + url;
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(full); if (hit) { post({ t: 'progress', p: base + peso, msg: 'Modelo em cache' }); return new Uint8Array(await hit.arrayBuffer()); } } catch (e) { cache = null; }
  const r = await fetch(full);
  if (!r.ok) throw new Error('Não consegui baixar ' + url + ' (' + r.status + ')');
  const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); n += value.length;
    if (total) post({ t: 'progress', p: base + peso * n / total, msg: 'Baixando o modelo de IA (só na 1ª vez)…' });
  }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  if (cache) { try { await cache.put(full, new Response(out.slice().buffer)); } catch (e) { /* sem espaço: segue sem cache */ } }
  return out;
}

async function init() {
  if (enc && dec) { post({ t: 'ready' }); return; }
  const pesos = ENC.map(() => .88 / ENC.length), partes = []; let b = 0;
  for (let i = 0; i < ENC.length; i++) { partes.push(await baixar(ENC[i], pesos[i], b)); b += pesos[i]; }
  const d = await baixar(DEC, .07, b);
  const tot = partes.reduce((s, p) => s + p.length, 0), e = new Uint8Array(tot); let o = 0;
  for (const p of partes) { e.set(p, o); o += p.length; }
  post({ t: 'progress', p: .97, msg: 'Preparando a IA…' });
  enc = await ort.InferenceSession.create(e, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  dec = await ort.InferenceSession.create(d, { executionProviders: ['wasm'] });
  post({ t: 'ready' });
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.t === 'init') return await init();
    if (m.t === 'embed') {
      if (!enc) await init();
      if (m.key && m.key === embKey && emb) return post({ t: 'embedded', id: m.id, cached: true });
      const t0 = performance.now();
      const out = await enc.run({ input_image: new ort.Tensor('float32', m.img, [IH, IW, 3]) });
      emb = out.image_embeddings; embKey = m.key || '';
      return post({ t: 'embedded', id: m.id, ms: Math.round(performance.now() - t0) });
    }
    if (m.t === 'setEmbedding') { emb = new ort.Tensor('float32', m.data, [1, 256, 64, 64]); embKey = m.key; return post({ t: 'embedded', id: m.id, cached: true }); }
    if (m.t === 'getEmbedding') { const c = emb.data.slice(); return post({ t: 'embedding', id: m.id, data: c }, [c.buffer]); }
    if (m.t === 'decode') {
      const P = m.points.concat([[0, 0, -1]]), n = P.length, c = new Float32Array(n * 2), l = new Float32Array(n);
      P.forEach((p, i) => { c[i * 2] = p[0]; c[i * 2 + 1] = p[1]; l[i] = p[2]; });
      const out = await dec.run({
        image_embeddings: emb,
        point_coords: new ort.Tensor('float32', c, [1, n, 2]),
        point_labels: new ort.Tensor('float32', l, [1, n]),
        mask_input: new ort.Tensor('float32', m.mask || new Float32Array(256 * 256), [1, 1, 256, 256]),
        has_mask_input: new ort.Tensor('float32', new Float32Array([m.mask ? 1 : 0]), [1]),
        orig_im_size: new ort.Tensor('float32', new Float32Array([IH, IW]), [2]),
      });
      const masks = out.masks, iou = out.iou_predictions.data, k0 = masks.dims[1];
      let k = 0; for (let i = 1; i < k0; i++) if (iou[i] > iou[k]) k = i;
      const sz = IH * IW;
      if (m.todas) {                                           // todas as opções (do recorte mais justo ao mais amplo)
        const all = [], tr = [];
        for (let i = 0; i < k0; i++) { const l = masks.data.slice(i * sz, (i + 1) * sz); all.push({ logits: l, iou: iou[i] }); tr.push(l.buffer); }
        return post({ t: 'masks', id: m.id, all }, tr);
      }
      const logits = masks.data.slice(k * sz, (k + 1) * sz);
      const lsz = 256 * 256, low = out.low_res_masks.data.slice(k * lsz, (k + 1) * lsz);
      return post({ t: 'mask', id: m.id, logits, low, iou: iou[k] }, [logits.buffer, low.buffer]);
    }
  } catch (e) {
    post({ t: 'error', id: m.id, msg: String(e && e.message || e) });
  }
};
