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
    caneca: { nome: 'Caneca (1)', caneca: 1, en: 'one plain blank pure white glossy ceramic coffee mug (classic straight cylindrical 11 oz shape) standing on a surface, seen from the front at eye level, handle visible on the right side, the whole mug fully visible' },
    caneca3: { nome: 'Canecas (3)', caneca: 3, en: 'three identical plain blank pure white glossy ceramic coffee mugs (classic straight cylindrical 11 oz shape) standing in a row with small gaps, seen from the front at eye level: the left mug handle pointing left, the middle mug facing the camera with its handle hidden behind it, the right mug handle pointing right, all mugs fully visible' },
    caneca2: { nome: 'Canecas (2)', caneca: 2, en: 'two identical plain blank pure white glossy ceramic coffee mugs (classic straight cylindrical 11 oz shape) standing side by side with a small gap, seen from the front at eye level, the left mug handle pointing left and the right mug handle pointing right, both mugs fully visible' },
  };
  const ehCaneca = (tipo) => !!(PRODUTOS[tipo] && PRODUTOS[tipo].caneca);
  /* regras fixas que tornam a máscara fácil e o resultado realista (vão sempre no final do prompt) */
  const REGRAS = 'The white product has NO print, NO logo, NO text, NO pattern. Nothing covers or overlaps the product: no hands, arms, hair, straps, bags, jewelry or objects in front of it. The whole product is inside the frame with a small margin. Background and clothing around the product are clearly NOT white (use colors with good contrast). Soft diffuse natural light, gentle realistic fabric folds, sharp focus on the product, photorealistic professional product mockup photography, 85mm lens, square 1:1 composition.';
  const REGRAS_C = 'The white mug has NO print, NO logo, NO text, NO pattern. Nothing covers or overlaps the mug body: no hands, steam, spoons or objects in front of it. The whole mug is inside the frame with a margin, not cropped. The surface and background around the mug are clearly NOT white (use colors with good contrast). Soft natural light, realistic ceramic reflections, sharp focus on the mug, photorealistic product photography, square 1:1 composition.';
  /* a Cloudflare aceita até 2048 caracteres no prompt do FLUX: corta antes, sem quebrar palavra */
  const LIMITE = 1900, cabe = (t) => (t.length <= LIMITE ? t : t.slice(0, t.lastIndexOf(' ', LIMITE)));
  /* espera no máximo "ms"; se o Worker travar, passa para o próximo da lista */
  async function buscar(url, corpo, ms) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try { return await fetch(url, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: ac.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? `sem resposta em ${Math.round(ms / 1000)} s` : e.message); }
    finally { clearTimeout(t); }
  }
  /* limpa respostas do tipo: Here is the prompt: "..." */
  const limpa = (t) => t.replace(/^```\w*\s*|```\s*$/g, '').replace(/^(here('| i)s|sure|aqui est[áa])[^:\n]*:\s*/i, '').replace(/^prompt\s*:\s*/i, '').replace(/^["'“”\s]+|["'“”\s]+$/g, '').trim();
  const regras = (tipo) => (ehCaneca(tipo) ? REGRAS_C : REGRAS);

  async function groq(texto) {
    const urls = C.groq; let erro = null;
    for (let k = 0; k < urls.length; k++) {
      const url = urls[(gi + k) % urls.length];
      try {
        const r = await buscar(url, { prompt: texto }, 25000);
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
Write ONE prompt in English, max 70 words, describing: the setting/background, ${ehCaneca(tipo) ? 'the surface the mug stands on and decorative objects AROUND (never in front of) the mug' : "the person's style (if there is a person) with NON-white clothing on the rest of the body"}, lighting and mood that match the idea.
Rules: the product must stay plain pure white, fully visible and unobstructed; never mention prints, logos or text on it; no hands or objects in front of it.
Answer with the prompt only, no quotes, no explanations.`;
    const t = limpa(await groq(pedido));
    if (t.length < 20) throw new Error('resposta curta demais');
    // o produto vai sempre no começo: se a IA reescrever ou esquecer, a foto continua certa
    const sobra = LIMITE - p.en.length - regras(tipo).length - 4;  // corta a cena, nunca o produto nem as regras
    return `${p.en}. ${cabe(t.length > sobra ? t.slice(0, t.lastIndexOf(' ', sobra)) : t)} ${regras(tipo)}`;
  }
  const promptPadrao = (tipo, ideia) => `${(PRODUTOS[tipo] || PRODUTOS.masculina).en}, ${ideia ? 'scene: ' + ideia.slice(0, 500) + ', ' : ''}${regras(tipo)}`;

  async function flux(prompt) {
    const urls = C.flux; let erro = null;
    for (let k = 0; k < urls.length; k++) {
      const url = urls[(fi + k) % urls.length];
      try {
        const r = await buscar(url, { prompt: cabe(prompt) }, 90000);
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
  /* comando em português → ajustes da área da arte nas canecas (JSON). Unidades: px da foto e graus. */
  async function comandoCaneca(texto, mugs, sel, W, H) {
    const geo = mugs.map((m, i) => `caneca ${i + 1}${i === sel ? ' (selecionada)' : ''}: centro x=${Math.round(m.cx)}, largura=${Math.round(m.R * 2)}, topo y=${Math.round(m.yTopC)}, base y=${Math.round(m.yBotC)}, curva do topo=${Math.round(m.ryT)}, curva da base=${Math.round(m.ryB)}, giro=${(m.rot || 0).toFixed(1)}°, alça ${m.handle === 0 ? 'atrás' : m.handle < 0 ? 'esquerda' : 'direita'}`).join('\n');
    const pedido = `You convert a Portuguese instruction into adjustments of the print area drawn over mugs in a ${W}x${H} px photo (y grows downward).
Current mugs:
${geo}
Instruction: "${texto}"
Answer ONLY with one JSON object, no explanations: {"caneca":"sel","ops":[{"campo":"y","valor":-10,"unidade":"px"}],"alca":null}
- "caneca": "sel" (selected mug), "todas" (both/all mugs), or the mug number (1-based) when the instruction names one ("da esquerda" = 1, "da direita" = ${mugs.length}).
- "campo": "x" (move right +, left -), "y" (move down +, up -), "largura" (width: + wider, - narrower), "altura" (height, grows both ways: + taller), "topo" (top edge: + down, - up), "base" (bottom edge: + down, - up), "curvaTopo", "curvaBase" (deeper curve +, flatter -), "giro" (rotation, + clockwise).
- "valor": the number exactly as said by the user, with its sign; "unidade": "px", "%", "mm", "cm" or "graus" exactly as said. Do NOT convert units. If no amount is given use valor 2 and unidade "%" (giro: 1 "graus"); "um pouco" = 1 "%", "bastante" = 5 "%".
- "alca": "esquerda", "direita" or "atras" (handle hidden behind the mug) only if the instruction changes the handle side, else null.
- Several requests in one sentence = several items in "ops".
Examples:
"suba a arte 10px" -> {"caneca":"sel","ops":[{"campo":"y","valor":-10,"unidade":"px"}],"alca":null}
"as duas um pouco mais largas e 3% mais baixas" -> {"caneca":"todas","ops":[{"campo":"largura","valor":1,"unidade":"%"},{"campo":"y","valor":3,"unidade":"%"}],"alca":null}
"a da direita está torta, gire 2 graus para a esquerda" -> {"caneca":${mugs.length},"ops":[{"campo":"giro","valor":-2,"unidade":"graus"}],"alca":null}`;
    const t = (await groq(pedido)).replace(/```\w*/g, ''), ini = t.indexOf('{');
    if (ini < 0) throw new Error('a IA não devolveu ajustes');
    let nivel = 0, fimJ = -1;                                    // primeiro objeto JSON completo (ignora texto depois)
    for (let i = ini; i < t.length; i++) { if (t[i] === '{') nivel++; else if (t[i] === '}' && --nivel === 0) { fimJ = i; break; } }
    let j; try { j = JSON.parse(t.slice(ini, fimJ + 1)); } catch (e) { throw new Error('a IA respondeu num formato inválido'); }
    if (!Array.isArray(j.ops)) j.ops = []; return j;
  }
  return { PRODUTOS, ehCaneca, criarPrompt, promptPadrao, gerar, groq, comandoCaneca };
})();
