'use strict';
/* Admin › Planos e cobranças: edita data/planos.js (planos, limites, preços e o "interruptor" das cobranças).
   As mudanças ficam pendentes neste navegador e vão para o site com "Publicar no site", como os cenários. */
window.PlanosAdmin = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'almatie-admin-planos';
  const PADRAO = { etapa: 0, worker: '', planoPadrao: 'gratis', marcaDagua: 'Almatiê Art · versão grátis', planos: {} };
  const pub = JSON.parse(JSON.stringify(typeof PLANOS_CFG !== 'undefined' ? PLANOS_CFG : PADRAO));
  let pend = null; try { pend = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { pend = null; }
  const atual = () => JSON.parse(JSON.stringify(pend || pub));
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
        <label>Mockups por mês<input class="pl-mes" inputmode="numeric" value="${p.mes == null ? '' : esc(p.mes)}" placeholder="ilimitado"></label>
        <label>Mockups por dia<input class="pl-dia" inputmode="numeric" value="${p.dia == null ? '' : esc(p.dia)}" placeholder="ilimitado"></label>
      </div>
      <div class="pl-c">
        <label><input type="checkbox" class="pl-premium" ${p.premium ? 'checked' : ''}> Libera cenas ★ premium</label>
        <label><input type="checkbox" class="pl-lote" ${p.lote ? 'checked' : ''}> Baixar em lote (ZIP)</label>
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
      <div class="pl-g2">
        <label>Endereço do worker de assinaturas <input id="plWorker" value="${esc(c.worker)}" placeholder="https://almatie-assinaturas.SEU-USUARIO.workers.dev"></label>
        <label>Texto da marca d’água <input id="plMarca" value="${esc(c.marcaDagua)}"></label>
      </div>
      <div id="plLista">${Object.entries(c.planos).map(([id, p]) => linha(id, p, id === c.planoPadrao)).join('')}</div>
      <button type="button" class="btn ghost" id="plNovo">＋ Adicionar plano</button>`;
  }
  function ler() {
    const c = atual();
    c.etapa = +(document.querySelector('input[name=plEtapa]:checked') || { value: 0 }).value;
    c.worker = $('plWorker').value.trim(); c.marcaDagua = $('plMarca').value.trim() || 'Almatiê Art';
    c.planos = {};
    document.querySelectorAll('#plLista .pl').forEach((f) => {
      const q = (s) => f.querySelector(s), id = f.dataset.id;
      c.planos[id] = {
        nome: q('.pl-nome').value.trim() || id, preco: id === c.planoPadrao ? 0 : num(q('.pl-preco').value) || 0,
        mes: num(q('.pl-mes').value), dia: num(q('.pl-dia').value),
        premium: q('.pl-premium').checked, marcaDagua: q('.pl-marca').checked, lote: q('.pl-lote').checked, destaque: q('.pl-dest').checked,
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
    arquivo: () => ({ name: 'data/planos.js', data: `/* Planos e cobranças — gerado pelo admin (botão "Planos e cobranças"). Não precisa editar à mão.
   etapa 0 = desligado (site como hoje) · 1 = contas sem cobrança (tudo liberado, uso contado) · 2 = cobrando.
   Limites vazios (null) = ilimitado. O worker de assinaturas lê os PREÇOS deste arquivo. */
const PLANOS_CFG=${JSON.stringify(pend)};
` }),
    resumo: () => `planos e cobranças (etapa ${pend.etapa})`,
    publicado() { Object.assign(pub, pend); pend = null; try { localStorage.removeItem(KEY); } catch (e) { /* ok */ } },
  };
})();
