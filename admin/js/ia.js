'use strict';
/* Geração de cenários: o Groq escreve o prompt, o FLUX gera a foto.
   A foto é pensada para a máscara: produto branco, liso, inteiro, sem nada na frente, fundo que contrasta. */
const IA = (() => {
  const C = window.ADMIN_CONFIG;
  let gi = 0, fi = 0;

  const PRODUTOS = {
    masculina: { nome: 'Camiseta masculina', en: 'a man wearing a plain blank pure white crew-neck t-shirt, shown from the neck down to the hips, front view, torso centered' },
    feminina: { nome: 'Camiseta feminina', en: 'a woman wearing a plain blank pure white fitted crew-neck t-shirt, shown from the chin down to the hips, front view, torso centered' },
    ecobag: { nome: 'Ecobag', en: 'a plain blank pure white canvas tote bag, flat front panel facing the camera, centered, fully visible including both handles' },
    dupla: { nome: 'Dupla (duas camisetas)', en: 'two people side by side, each wearing a plain blank pure white crew-neck t-shirt, both shirts fully visible, front view' },
  };
  /* regras fixas que tornam a máscara fácil e o resultado realista (vão sempre no final do prompt) */
  const REGRAS = 'The white product has NO print, NO logo, NO text, NO pattern. Nothing covers or overlaps the product: no hands, arms, hair, straps, bags, jewelry or objects in front of it. The whole product is inside the frame with a small margin. Background and clothing around the product are clearly NOT white (use colors with good contrast). Soft diffuse natural light, gentle realistic fabric folds, sharp focus on the product, photorealistic professional product mockup photography, 85mm lens, square 1:1 composition.';

  async function groq(texto) {
    const urls = C.groq; let erro = null;
    for (let k = 0; k < urls.length; k++) {
      const url = urls[(gi + k) % urls.length];
      try {
        const r = await fetch(url, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: texto }) });
        const raw = await r.text(); let d = null; try { d = JSON.parse(raw); } catch (e) { /* texto puro */ }
        if (!r.ok) throw new Error((d && (d.error || d.message)) || raw.slice(0, 120) || ('HTTP ' + r.status));
        const resp = (d && (d.resposta || d.response || (d.result && d.result.response) || d.content || (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content))) || raw;
        gi = (gi + k + 1) % urls.length;
        return String(typeof resp === 'string' ? resp : JSON.stringify(resp)).trim();
      } catch (e) { erro = e; }
    }
    throw new Error('Nenhuma IA de texto respondeu' + (erro ? ': ' + erro.message : ''));
  }

  /* monta o prompt em inglês (o FLUX entende melhor) a partir da ideia em português */
  async function criarPrompt(tipo, ideia) {
    const p = PRODUTOS[tipo] || PRODUTOS.masculina;
    const pedido = `You write prompts for the FLUX image model to create PRODUCT MOCKUP photos.
Product (mandatory, keep it exactly): ${p.en}.
Scene idea from the client (Portuguese): "${ideia || 'ambiente moderno e elegante'}".
Write ONE prompt in English, max 90 words, describing: the setting/background, the person's style (if there is a person) with NON-white clothing on the rest of the body, lighting and mood that match the idea.
Rules: the product must stay plain pure white, fully visible and unobstructed; never mention prints, logos or text on it; no hands or objects in front of it.
Answer with the prompt only, no quotes, no explanations.`;
    let t = await groq(pedido);
    t = t.replace(/^["'“”\s]+|["'“”\s]+$/g, '').replace(/^prompt\s*:\s*/i, '');
    return `${t} ${REGRAS}`;
  }
  const promptPadrao = (tipo, ideia) => `${(PRODUTOS[tipo] || PRODUTOS.masculina).en}, ${ideia ? 'scene: ' + ideia + ', ' : ''}${REGRAS}`;

  async function flux(prompt) {
    const urls = C.flux; let erro = null;
    for (let k = 0; k < urls.length; k++) {
      const url = urls[(fi + k) % urls.length];
      try {
        const r = await fetch(url, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
        if (!r.ok) throw new Error((await r.text()).slice(0, 140) || ('HTTP ' + r.status));
        const b = await r.blob(); if (!b.type.startsWith('image/') || b.size < 2000) throw new Error('resposta sem imagem');
        fi = (fi + k + 1) % urls.length;
        return b;
      } catch (e) { erro = e; }
    }
    throw new Error('Nenhuma IA de imagem respondeu' + (erro ? ': ' + erro.message : ''));
  }
  /* várias opções em paralelo, cada uma num Worker diferente (divide a cota gratuita) */
  async function gerar(prompt, n, cada) {
    const tarefas = [];
    for (let i = 0; i < n; i++) { const p = flux(prompt).then((b) => { cada && cada(i, b); return b; }, (e) => { cada && cada(i, null, e); return null; }); tarefas.push(p); fi = (fi + 1) % C.flux.length; }
    return Promise.all(tarefas);
  }
  return { PRODUTOS, criarPrompt, promptPadrao, gerar, groq };
})();
