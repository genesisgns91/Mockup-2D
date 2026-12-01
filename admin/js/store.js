'use strict';
/* Rascunhos do editor (IndexedDB do navegador) + gerador de ZIP para enviar ao GitHub */
const Store = (() => {
  const open = () => new Promise((ok, ko) => { const r = indexedDB.open('almatie-admin', 1); r.onupgradeneeded = () => r.result.createObjectStore('cenas', { keyPath: 'key' }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function tx(mode, fn) { const d = await open(); return new Promise((ok, ko) => { const t = d.transaction('cenas', mode), q = fn(t.objectStore('cenas')); t.oncomplete = () => ok(q && q.result); t.onerror = () => ko(t.error); }); }
  return {
    get: (k) => tx('readonly', (s) => s.get(k)),
    all: () => tx('readonly', (s) => s.getAll()),
    put: (v) => tx('readwrite', (s) => s.put({ ...v, updated: Date.now() })),
    del: (k) => tx('readwrite', (s) => s.delete(k)),
  };
})();

const Zip = (() => {
  const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  /* files: [{name, data: Uint8Array|Blob|string}] → Blob (sem compressão: imagens já são comprimidas) */
  async function build(files) {
    const enc = new TextEncoder(), parts = [], central = []; let off = 0;
    for (const f of files) {
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : f.data;
      const name = enc.encode(f.name), c = crc(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint32(16, c, true); e.setUint32(20, data.length, true); e.setUint32(24, data.length, true); e.setUint16(28, name.length, true); e.setUint32(42, off, true);
      central.push(new Uint8Array(e.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = central.reduce((s, p) => s + p.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  return { build };
})();
