'use strict';
/* Admin › Planos e cobranças: edita data/planos.js (planos, limites, preços e o "interruptor" das cobranças).
   As mudanças ficam pendentes neste navegador e vão para o site com "Publicar no site", como os cenários. */
window.PlanosAdmin = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'almatie-admin-planos';
  const WORKER_PADRAO = 'https://almatie-assinaturas.almatie-stock.workers.dev';
  const PADRAO = { etapa: 0, worker: WORKER_PADRAO, planoPadrao: 'gratis', marca: { texto: 'Almatiê', tamanho: 20, margemMm: 5, opacidade: 0.5 }, pro3d: [], premium3d: [], planos: {} };
  const NV_TAG = ['livre', 'PRO', '★ Premium'];
  let nivel3d = { pro: [], premium: [] };
  const nivelDe = (id) => (nivel3d.premium.includes(id) ? 2 : nivel3d.pro.includes(id) ? 1 : 0);
  const MODELOS_3D = 'https://genesisgns91.github.io/Mockup/modelos.json';   // lista publicada pelo Mockup 3D
  const pub = JSON.parse(JSON.stringify(typeof PLANOS_CFG !== 'undefined' ? PLANOS_CFG : PADRAO));
  let pend = null; try { pend = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { pend = null; }
  const atual = () => { const c = JSON.parse(JSON.stringify(pend || pub)); c.marca = Object.assign({}, PADRAO.marca, c.marca || {}); c.premium3d = c.premium3d || []; c.pro3d = c.pro3d || []; if (!c.worker) c.worker = WORKER_PADRAO; delete c.marcaDagua; return c; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v) => { const t = String(v).trim().replace(',', '.'); return t === '' ? null : Math.max(0, +t || 0); };
  const ETAPAS = [
    ['0', 'Desligado', 'O site funciona como hoje, sem login.'],
    ['1', 'Contas, sem cobrar', 'Aparece “Entrar”. O uso é contado, mas ninguém é bloqueado: tudo liberado e grátis.'],
    ['2', 'Cobrando', 'Valem os limites, as cenas ★ premium, a marca d’água do grátis e o botão “Assinar”.'],
  ];

  function linha(id, p, padrao) {
    return `<fieldset class="pl" data-id="${esc(id)}">
      <legend><input class="pl-nome" value="${esc(p.nome)}" aria-label="Nome do plano"> <code>${esc(id)}</code>${padrao ? ' <span class="pl-pad">plano de quem não assina</span>' : ' <button type="button" class="pl-del" title="Remover este plano">remover</button>'}</legend>
      <div class="pl-g">
        <label>Preço/mês (R$)<input class="pl-preco" inputmode="decimal" value="${padrao ? 0 : esc(String(p.preco).replace(".", ","))}" ${padrao ? 'disabled' : ''}></label>
        <label>Downloads por mês<input class="pl-mes" inputmode="numeric" value="${p.mes == null ? '' : esc(p.mes)}" placeholder="ilimitado"></label>
        <label>Downloads por dia<input class="pl-dia" inputmode="numeric" value="${p.dia == null ? '' : esc(p.dia)}" placeholder="ilimitado"></label>
      </div>
      <div class="pl-c">
        <label class="pl-ac">Conteúdo liberado <select class="pl-acesso">${['Só os livres', 'Livres + PRO', 'Tudo (PRO e ★ Premium)'].map((t, i) => `<option value="${i}" ${(p.acesso != null ? +p.acesso : p.premium ? 2 : 0) === i ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label><input type="checkbox" class="pl-lote" ${p.lote ? 'checked' : ''}> Baixar em lote (ZIP)</label>
        <label><input type="checkbox" class="pl-video" ${p.video ? 'checked' : ''}> Vídeos (3D)</label>
        <label><input type="checkbox" class="pl-marca" ${p.marcaDagua ? 'checked' : ''}> Marca d’água</label>
        <label><input type="checkbox" class="pl-dest" ${p.destaque ? 'checked' : ''}> Destacar na tela de planos</label>
      </div>
      <label class="pl-it">O que aparece no cartão do plano (uma linha por item)<textarea class="pl-itens" rows="3">${esc((p.itens || []).join('\n'))}</textarea></label>
    </fieldset>`;
  }
  function montar() {
    const c = atual();
    $('plCorpo').innerHTML = `
      <div class="pl-etapas">${ETAPAS.map(([v, t, d]) => `<label class="pl-et${String(c.etapa) === v ? ' on' : ''}"><input type="radio" name="plEtapa" value="${v}" ${String(c.etapa) === v ? 'checked' : ''}><b>${v} · ${t}</b><small>${d}</small></label>`).join('')}</div>
      <label class="pl-w">Endereço do worker de assinaturas <input id="plWorker" value="${esc(c.worker)}" placeholder="https://almatie-assinaturas.SEU-USUARIO.workers.dev"></label>
      <h3 class="pl-t">Marca d’água <small>(planos com “Marca d’água” marcada · canto inferior direito)</small></h3>
      <div class="pl-g4">
        <label>Texto<input id="plMarca" value="${esc(c.marca.texto)}"></label>
        <label>Tamanho (px numa imagem de 1080 px)<input id="plMarcaT" inputmode="numeric" value="${esc(c.marca.tamanho)}"></label>
        <label>Distância da borda (mm)<input id="plMarcaM" inputmode="decimal" value="${esc(String(c.marca.margemMm).replace('.', ','))}"></label>
        <label>Opacidade (%)<input id="plMarcaO" inputmode="numeric" value="${Math.round(c.marca.opacidade * 100)}"></label>
      </div>
      <canvas id="plMarcaPrev" width="540" height="300" class="pl-prev" title="Prévia numa imagem de 1080 px (mostrada pela metade)"></canvas>
      <h3 class="pl-t">Planos <small>(os downloads somam o Mockup 2D e o Mockup 3D)</small></h3>
      <div id="plLista">${Object.entries(c.planos).map(([id, p]) => linha(id, p, id === c.planoPadrao)).join('')}</div>
      <button type="button" class="btn ghost" id="plNovo">＋ Adicionar plano</button>
      <h3 class="pl-t">Nível dos modelos 3D <small>(clique para trocar: livre → PRO → ★ Premium · as cenas 2D são marcadas no botão ★ de cada miniatura)</small></h3>
      <div id="pl3d" class="pl-3d"><p class="hint">Carregando a lista de modelos do Mockup 3D…</p></div>`;
    nivel3d = { pro: c.pro3d.slice(), premium: c.premium3d.slice() };
    desenhaPrevia(); carrega3d();
  }
  function ler() {
    const c = atual();
    c.etapa = +(document.querySelector('input[name=plEtapa]:checked') || { value: 0 }).value;
    c.worker = $('plWorker').value.trim();
    c.marca = { texto: $('plMarca').value.trim() || 'Almatiê', tamanho: Math.max(6, num($('plMarcaT').value) || 20), margemMm: num($('plMarcaM').value) ?? 5, opacidade: Math.min(100, Math.max(5, num($('plMarcaO').value) || 50)) / 100 };
    c.pro3d = nivel3d.pro.slice(); c.premium3d = nivel3d.premium.slice();
    c.planos = {};
    document.querySelectorAll('#plLista .pl').forEach((f) => {
      const q = (s) => f.querySelector(s), id = f.dataset.id;
      c.planos[id] = {
        nome: q('.pl-nome').value.trim() || id, preco: id === c.planoPadrao ? 0 : num(q('.pl-preco').value) || 0,
        mes: num(q('.pl-mes').value), dia: num(q('.pl-dia').value),
        acesso: +q('.pl-acesso').value, premium: +q('.pl-acesso').value === 2, marcaDagua: q('.pl-marca').checked, lote: q('.pl-lote').checked, video: q('.pl-video').checked, destaque: q('.pl-dest').checked,
        itens: q('.pl-itens').value.split('\n').map((x) => x.trim()).filter(Boolean),
      };
    });
    return c;
  }
  function validar(c) {
    const pagos = Object.entries(c.planos).filter(([id]) => id !== c.planoPadrao);
    if (c.etapa >= 2) {
      if (!/^https:\/\/.+/.test(c.worker)) return 'Para cobrar, preencha o endereço do worker de assinaturas (veja assinaturas/LEIA-ME.md).';
      if (!pagos.some(([, p]) => p.preco > 0)) return 'Para cobrar, pelo menos um plano precisa ter preço.';
    }
    for (const [, p] of pagos) if (p.preco > 0 && p.preco < 1) return 'O Mercado Pago não aceita assinaturas abaixo de R$ 1,00.';
    return '';
  }

  function abrir() { montar(); $('plStatus').textContent = pend ? 'Há mudanças ainda não publicadas.' : ''; $('plModal').hidden = false; }
  $('btnPlanos').onclick = abrir;
  $('plFechar').onclick = () => { $('plModal').hidden = true; };
  $('plModal').onclick = (e) => { if (e.target === $('plModal')) $('plModal').hidden = true; };
  /* prévia da marca d'água numa imagem de 1080 px */
  function desenhaPrevia() {
    const cv = $('plMarcaPrev'); if (!cv) return;
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, k = 0.5;           // 540 px de tela = 1080 px de imagem
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#c9b7a6'); gr.addColorStop(1, '#5d4a5f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6'; g.fillRect(w * 0.3, h * 0.15, w * 0.4, h * 0.7);
    const t = $('plMarca').value || 'Almatiê', tam = (num($('plMarcaT').value) || 20) * k, mg = (num($('plMarcaM').value) ?? 5) * 96 / 25.4 * k, op = Math.min(100, Math.max(5, num($('plMarcaO').value) || 50)) / 100;
    g.font = `600 ${tam}px Georgia, serif`; g.textAlign = 'right'; g.lineWidth = Math.max(1, tam / 12); g.lineJoin = 'round';
    g.strokeStyle = `rgba(0,0,0,${op * 0.55})`; g.strokeText(t, w - mg, h - mg); g.fillStyle = `rgba(255,255,255,${op})`; g.fillText(t, w - mg, h - mg);
  }
  $('plCorpo').addEventListener('input', (e) => { if (/^plMarca/.test(e.target.id)) desenhaPrevia(); });
  /* lista dos modelos 3D publicada pelo Mockup 3D (modelos.json) */
  async function carrega3d() {
    const box = $('pl3d');
    try {
      const r = await fetch(MODELOS_3D + '?t=' + Date.now()); if (!r.ok) throw 0;
      const lista = await r.json(), grupos = {};
      lista.forEach((m) => { (grupos[m.grupo || 'Outros'] = grupos[m.grupo || 'Outros'] || []).push(m); });
      box.innerHTML = Object.entries(grupos).map(([g, ms]) => `<fieldset><legend>${esc(g)}</legend>${ms.map((m) => { const n = nivelDe(m.id); return `<button type="button" class="m3 nv${n}" data-id="${esc(m.id)}" data-n="${n}" title="${esc(m.nome)} — clique para trocar o nível (livre → PRO → ★ Premium)">${m.thumb ? `<img src="${esc(m.thumb)}" alt="" loading="lazy">` : ''}<span>${esc(m.nome)}</span><b>${NV_TAG[n]}</b></button>`; }).join('')}</fieldset>`).join('');
    } catch (e) {
      box.innerHTML = `<p class="hint err">Não consegui ler a lista de modelos do Mockup 3D (${esc(MODELOS_3D)}). Ela aparece depois que o Mockup 3D atualizado for publicado. Os modelos já marcados continuam valendo.</p>`;
    }
  }
  /* modelos 3D: cada clique troca o nível (livre → PRO → ★ Premium) */
  $('plCorpo').addEventListener('click', (e) => {
    const b = e.target.closest('.m3'); if (!b) return;
    const id = b.dataset.id, n = (nivelDe(id) + 1) % 3;
    nivel3d.pro = nivel3d.pro.filter((x) => x !== id); nivel3d.premium = nivel3d.premium.filter((x) => x !== id);
    if (n === 1) nivel3d.pro.push(id); if (n === 2) nivel3d.premium.push(id);
    b.className = 'm3 nv' + n; b.querySelector('b').textContent = NV_TAG[n];
    b.animate([{ transform: 'scale(.92)' }, { transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  });
  $('plCorpo').addEventListener('change', (e) => {
    if (e.target.name === 'plEtapa') document.querySelectorAll('.pl-et').forEach((l) => l.classList.toggle('on', l.contains(e.target)));
  });
  $('plCorpo').addEventListener('click', (e) => {
    if (e.target.closest('.pl-del')) { const f = e.target.closest('.pl'); if (confirm(`Remover o plano “${f.querySelector('.pl-nome').value}”? Quem já assina continua com a assinatura no Mercado Pago até cancelar.`)) f.remove(); }
    if (e.target.id === 'plNovo') {
      let id = prompt('Código curto do novo plano (sem espaços, ex.: premium, anual):', ''); if (!id) return;
      id = id.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!id || document.querySelector(`#plLista .pl[data-id="${id}"]`)) return alert('Código vazio ou já usado.');
      $('plLista').insertAdjacentHTML('beforeend', linha(id, { nome: id, preco: 9.9, mes: 100, dia: null, itens: [] }, false));
    }
  });
  $('plSalvar').onclick = () => {
    const c = ler(), erro = validar(c);
    if (erro) { $('plStatus').textContent = erro; $('plStatus').className = 'hint err'; return; }
    if (c.etapa >= 2 && pub.etapa < 2 && !confirm('Ligar as COBRANÇAS?\n\nDepois de publicar: limites, cenas premium e marca d’água passam a valer no site e o botão “Assinar” aparece.\nConfira antes se fez o teste completo com as credenciais de TESTE do Mercado Pago.')) return;
    pend = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* só nesta sessão */ }
    $('plModal').hidden = true; window.adminContarPendentes && adminContarPendentes();
    toast_('Planos salvos. Clique em “Publicar no site” para valer.');
  };
  $('plDescartar').onclick = () => { if (!pend || !confirm('Descartar as mudanças não publicadas nos planos?')) return; pend = null; try { localStorage.removeItem(KEY); } catch (e) { /* ok */ } montar(); $('plStatus').textContent = ''; window.adminContarPendentes && adminContarPendentes(); };
  function toast_(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; $('toasts').appendChild(t); setTimeout(() => t.remove(), 3200); }

  return {
    pendente: () => !!pend,
    arquivo: () => ({ name: 'data/planos.js', data: `/* Planos e cobranças — gerado pelo admin do Mockup 2D (botão "Planos e cobranças"). Não precisa editar à mão.
   Vale para o Mockup 2D E o Mockup 3D (uma conta, uma assinatura, os downloads somam nos dois).
   etapa 0 = desligado (site como hoje) · 1 = contas sem cobrança (tudo liberado, uso contado) · 2 = cobrando.
   Limites vazios (null) = ilimitado. O worker de assinaturas lê os PREÇOS deste arquivo. */
const PLANOS_CFG=${JSON.stringify(pend)};
` }),
    resumo: () => `planos e cobranças (etapa ${pend.etapa})`,
    publicado() { Object.assign(pub, pend); pend = null; try { localStorage.removeItem(KEY); } catch (e) { /* ok */ } },
  };
})();
