'use strict';
/* =====================================================================
   Contas e assinaturas do site (Firebase Auth + Firestore + worker do Mercado Pago)
   Controlado por js/conta-config.js. Com "ligado:false" este arquivo não faz nada.

   Firestore (regras em assinaturas/firestore.rules):
     usuarios/{uid}    → { email, nome, criadoEm, aceiteTermos }         (escrito pelo próprio cliente)
     uso/{uid}         → { m202612: 37, ... }  contagem de imagens por mês (escrito pelo próprio cliente)
     assinantes/{uid}  → { plano, status, mpId, proximaCobranca, ... }   (escrito SÓ pelo worker)
   Observação honesta: num site estático os limites são aplicados no navegador. Eles impedem o uso comum,
   mas não um usuário técnico decidido. Para mockups isso é o padrão do mercado; a cobrança em si
   (quem pagou, qual plano) é decidida no worker e no Mercado Pago, e o cliente não consegue alterar.
   ===================================================================== */
(() => {
  const CFG = window.CONTA_CONFIG;
  if (!CFG || !CFG.ligado) return;                             // etapa 0: site igual a hoje

  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const addScript = (src) => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  const mesAtual = () => { const d = new Date(); return 'm' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0'); };
  const diaAtual = () => { const d = new Date(); return 'd' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
  const lim = (v) => (v == null || v === '' ? Infinity : +v);
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let auth = null, fs = null, user = null, assin = null, usoMes = 0, usoDia = 0, pendente = 0, flushT = null, pronto = null;
  const btn = $('contaBtn'), btnTxt = $('contaTxt');
  btn.hidden = false;

  /* ---------- plano efetivo ---------- */
  function planoId() {
    if (assin && CFG.planos[assin.plano]) {
      if (assin.status === 'authorized') return assin.plano;
      if (assin.status === 'cancelled' && assin.validoAte && new Date(assin.validoAte) > new Date()) return assin.plano;   // cancelou, mas o mês pago continua valendo
    }
    return CFG.planoPadrao;
  }
  const plano = () => CFG.planos[planoId()];
  const usado = () => usoMes + pendente, usadoDia = () => usoDia + pendente;
  /* quantas imagens ainda cabem no plano agora (mês e dia) */
  const resta = () => Math.min(lim(plano().mes) - usado(), lim(plano().dia) - usadoDia());

  /* ---------- Firebase (carregado só quando ligado) ---------- */
  pronto = (async () => {
    for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) await addScript(SDK + f);
    firebase.initializeApp(CFG.firebase);
    auth = firebase.auth(); fs = firebase.firestore();
    await new Promise((ok) => {
      let primeira = true;
      auth.onAuthStateChanged(async (u) => {
        user = u; assin = null; usoMes = 0; usoDia = 0;
        if (u) await carregar();
        atualizaBotao();
        if (primeira) { primeira = false; ok(); }
      });
    });
    retornoPagamento();
  })().catch((e) => { console.error('conta:', e); btn.hidden = true; });

  async function carregar() {
    const uid = user.uid;
    try {
      const [ud, ad, sd] = await Promise.all([fs.doc('usuarios/' + uid).get(), fs.doc('assinantes/' + uid).get(), fs.doc('uso/' + uid).get()]);
      if (!ud.exists) await fs.doc('usuarios/' + uid).set({ email: user.email || '', nome: user.displayName || '', criadoEm: firebase.firestore.FieldValue.serverTimestamp(), aceiteTermos: firebase.firestore.FieldValue.serverTimestamp() });
      assin = ad.exists ? ad.data() : null;
      const uso = sd.exists ? sd.data() : {}; usoMes = uso[mesAtual()] || 0; usoDia = uso[diaAtual()] || 0;
    } catch (e) { console.warn('conta: leitura', e); }
  }
  function atualizaBotao() {
    btnTxt.textContent = user ? (plano().nome) : 'Entrar';
    btn.title = user ? (user.email || 'Minha conta') + ' · plano ' + plano().nome : 'Entrar ou criar conta';
    btn.classList.toggle('logado', !!user);
  }

  /* ---------- contagem de uso (agrupa gravações para gastar pouco da cota grátis do Firestore) ---------- */
  function contar(n) {
    if (!user || !n) return;
    pendente += n; clearTimeout(flushT); flushT = setTimeout(flush, 2500);
  }
  async function flush() {
    if (!user || !pendente) return;
    const n = pendente; pendente = 0;
    const inc = firebase.firestore.FieldValue.increment(n);
    try { await fs.doc('uso/' + user.uid).set({ [mesAtual()]: inc, [diaAtual()]: inc }, { merge: true }); usoMes += n; usoDia += n; }
    catch (e) { pendente += n; }
  }
  addEventListener('pagehide', flush);

  /* ---------- marca d'água (plano grátis com cobranças ligadas) ---------- */
  async function marcaDagua(blob) {
    const img = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const fz = Math.round(c.width / 26); g.font = `700 ${fz}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(c.width / 2, c.height / 2); g.rotate(-Math.PI / 7);
    const passoX = fz * 13, passoY = fz * 4.2;
    for (let y = -c.height; y <= c.height; y += passoY) for (let x = -c.width; x <= c.width; x += passoX) {
      const xo = x + ((Math.round(y / passoY) % 2) ? passoX / 2 : 0);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillText(CFG.marcaDagua, xo + 1, y + 1);
      g.fillStyle = 'rgba(40,20,50,.16)'; g.fillText(CFG.marcaDagua, xo, y);
    }
    g.restore();
    return new Promise((ok) => c.toBlob(ok, blob.type || 'image/png', 0.92));
  }

  /* ---------- porta de saída: toda imagem que o cliente leva passa por aqui ---------- */
  async function saida(blob, key, n = 1, lote = false) {
    await pronto;
    if (!CFG.cobrar) { contar(n); return blob; }                  // etapa 1: só conta, não bloqueia
    if (!user) { if (!lote) abrir('entrar', 'Entre (é grátis) para baixar seus mockups.'); return null; }
    const p = plano();
    if (typeof PREMIUM_SET !== 'undefined' && PREMIUM_SET.has(key) && !p.premium) { if (!lote) abrir('planos', '★ Esta cena é premium. Ela faz parte do plano ' + nomesCom('premium') + '.'); return null; }
    if (n > resta()) { if (!lote) abrir('planos', lim(p.dia) - usadoDia() < n ? `Você usou os ${p.dia} mockups de hoje do plano ${p.nome}. Volte amanhã ou conheça os planos.` : `Você usou os ${p.mes} mockups do plano ${p.nome} neste mês.`); return null; }
    contar(n);
    return p.marcaDagua ? marcaDagua(blob) : blob;
  }
  async function podeLote(keys) {
    await pronto;
    if (!CFG.cobrar) return true;
    if (!user) { abrir('entrar', 'Entre para baixar em lote.'); return false; }
    if (!plano().lote) { abrir('planos', 'Baixar em lote (ZIP) faz parte dos planos ' + nomesCom('lote') + '.'); return false; }
    const r = resta();
    if (r <= 0) { abrir('planos', 'Você já usou todos os mockups disponíveis agora no seu plano.'); return false; }
    if (keys.length > r && !confirm(`Seu plano tem ${r} mockup(s) disponíveis agora. Gerar os primeiros ${r}?`)) return false;
    return true;
  }
  const nomesCom = (campo) => Object.values(CFG.planos).filter((p) => p[campo]).map((p) => p.nome).join(' ou ');

  /* ---------- janela da conta: entrar, minha conta, planos ---------- */
  const dlg = document.createElement('dialog'); dlg.id = 'contaDlg'; document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  const msgErro = (e) => ({
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'Senha incorreta.', 'auth/user-not-found': 'Não existe conta com este e-mail. Use "Criar conta".',
    'auth/email-already-in-use': 'Este e-mail já tem conta. Use "Entrar".', 'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/invalid-email': 'E-mail inválido.', 'auth/popup-closed-by-user': 'Janela do Google fechada.', 'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
    'auth/unauthorized-domain': 'Este endereço do site ainda não foi autorizado no Firebase (veja o LEIA-ME de assinaturas).',
  }[e && e.code] || 'Não foi possível concluir. Tente de novo.');

  async function abrir(tela, aviso) {
    await pronto;
    if (!user && tela !== 'planos') tela = 'entrar';
    const termos = `<a href="${CFG.termos}" target="_blank" rel="noopener">Termos de uso</a> e a <a href="${CFG.privacidade}" target="_blank" rel="noopener">Política de privacidade</a>`;
    const topo = (t) => `<div class="dh"><b>${t}</b><button class="btn ghost sm" type="button" data-c="fechar">Fechar</button></div>${aviso ? `<div class="ct-aviso">${escH(aviso)}</div>` : ''}`;
    let h = '';
    if (tela === 'entrar') {
      h = topo('Entrar no Almatiê Art') + `<div class="ct-body">
        <button class="btn ct-google" type="button" data-c="google"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuar com Google</button>
        <div class="ct-ou"><span>ou com e-mail</span></div>
        <input id="ctEmail" type="email" autocomplete="email" placeholder="seu@email.com">
        <input id="ctSenha" type="password" autocomplete="current-password" placeholder="Senha (mínimo 6 caracteres)">
        <div class="ct-row"><button class="btn primary" type="button" data-c="entrar">Entrar</button><button class="btn ghost" type="button" data-c="criar">Criar conta</button></div>
        <button class="ct-link" type="button" data-c="esqueci">Esqueci a senha</button>
        <p class="ct-msg" id="ctMsg"></p>
        <p class="ct-legal">Ao continuar, você concorda com os ${termos}.</p></div>`;
    } else if (tela === 'conta') {
      const p = plano(), lm = lim(p.mes), ld = lim(p.dia), u = usado(), pct = isFinite(lm) ? Math.min(100, Math.round(u / lm * 100)) : 0;
      const st = assin ? ({ authorized: 'ativa', pending: 'aguardando pagamento', paused: 'pausada', cancelled: 'cancelada' }[assin.status] || assin.status) : null;
      h = topo('Minha conta') + `<div class="ct-body">
        <div class="ct-user"><b>${escH(user.displayName || user.email)}</b>${user.displayName ? `<small>${escH(user.email || '')}</small>` : ''}</div>
        <div class="ct-plano"><span>Plano atual</span><b>${escH(p.nome)}</b>${st ? `<small>Assinatura ${escH(st)}${assin.status === 'authorized' && assin.proximaCobranca ? ' · próxima cobrança ' + new Date(assin.proximaCobranca).toLocaleDateString('pt-BR') : ''}${assin.status === 'cancelled' && assin.validoAte ? ' · plano válido até ' + new Date(assin.validoAte).toLocaleDateString('pt-BR') : ''}</small>` : ''}</div>
        ${CFG.cobrar ? `<div class="ct-uso"><div class="ct-uso-t"><span>Mockups neste mês</span><b>${isFinite(lm) ? u + ' de ' + lm : u + ' · ilimitado'}</b></div>${isFinite(lm) ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}${isFinite(ld) ? `<small>Hoje: ${usadoDia()} de ${ld}</small>` : ''}</div>` : `<div class="ct-uso"><div class="ct-uso-t"><span>Mockups neste mês</span><b>${u}</b></div><small>Durante o período de lançamento, tudo é liberado e gratuito.</small></div>`}
        <div class="ct-row">${CFG.cobrar ? `<button class="btn primary" type="button" data-c="planos">${planoId() === CFG.planoPadrao ? 'Ver planos' : 'Mudar de plano'}</button>` : ''}
        ${assin && assin.status === 'authorized' && CFG.worker ? '<button class="btn ghost" type="button" data-c="cancelar">Cancelar assinatura</button>' : ''}
        <button class="btn ghost" type="button" data-c="sair">Sair</button></div>
        <p class="ct-msg" id="ctMsg"></p></div>`;
    } else if (tela === 'planos') {
      const atual = planoId();
      h = topo('Planos') + `<div class="ct-planos">${Object.entries(CFG.planos).map(([id, p]) => `
        <div class="ct-card${p.destaque ? ' dest' : ''}${id === atual ? ' atual' : ''}">${p.destaque ? '<span class="ct-sel">Mais completo</span>' : ''}
          <b>${escH(p.nome)}</b><div class="ct-preco">${p.preco ? brl(p.preco) + '<small>/mês</small>' : 'Grátis'}</div>
          <ul>${p.itens.map((x) => `<li>${escH(x)}</li>`).join('')}</ul>
          ${id === atual ? '<span class="ct-tag">Seu plano</span>' : p.preco ? `<button class="btn primary" type="button" data-c="assinar" data-p="${id}"${CFG.worker ? '' : ' disabled title="Em breve"'}>Assinar</button>` : ''}
        </div>`).join('')}</div>
        <p class="ct-legal" style="padding:0 18px 16px">Pagamento recorrente pelo Mercado Pago (cartão). Cancele quando quiser em "Minha conta". ${termos}.</p><p class="ct-msg" id="ctMsg" style="padding:0 18px"></p>`;
    }
    dlg.innerHTML = h; dlg.dataset.tela = tela;
    if (!dlg.open) dlg.showModal();
  }
  const msg = (t, erro) => { const m = $('ctMsg'); if (m) { m.textContent = t; m.classList.toggle('err', !!erro); } };

  dlg.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    const c = b.dataset.c, email = () => ($('ctEmail').value || '').trim(), senha = () => $('ctSenha').value || '';
    try {
      if (c === 'fechar') dlg.close();
      else if (c === 'google') { msg('Abrindo o Google…'); await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' })); await depoisEntrar(); }
      else if (c === 'entrar') { msg('Entrando…'); await auth.signInWithEmailAndPassword(email(), senha()); await depoisEntrar(); }
      else if (c === 'criar') { msg('Criando sua conta…'); await auth.createUserWithEmailAndPassword(email(), senha()); await depoisEntrar(); }
      else if (c === 'esqueci') { if (!email()) return msg('Digite o seu e-mail acima e toque em "Esqueci a senha".', true); await auth.sendPasswordResetEmail(email()); msg('Enviamos um link para redefinir a senha. Veja o seu e-mail.'); }
      else if (c === 'sair') { await flush(); await auth.signOut(); dlg.close(); toast('Você saiu da conta'); }
      else if (c === 'planos') abrir('planos');
      else if (c === 'assinar') await assinar(b.dataset.p, b);
      else if (c === 'cancelar') await cancelar(b);
    } catch (err) { msg(msgErro(err), true); }
  });
  async function depoisEntrar() {
    for (let i = 0; i < 40 && !user; i++) await new Promise((r) => setTimeout(r, 100));
    await carregar(); atualizaBotao(); dlg.close(); toast('Bem-vindo(a)! ✓');
  }

  /* ---------- assinatura no Mercado Pago (via worker) ---------- */
  async function chamaWorker(rota, corpo) {
    const tk = await user.getIdToken();
    const r = await fetch(CFG.worker.replace(/\/$/, '') + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(corpo || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.erro || 'falha'), { code: 'worker', detalhe: j.erro });
    return j;
  }
  async function assinar(id, b) {
    if (!user) return abrir('entrar', 'Entre primeiro para assinar.');
    b.disabled = true; msg('Abrindo o Mercado Pago…');
    try { const j = await chamaWorker('/assinar', { plano: id }); location.href = j.url; }
    catch (e) { b.disabled = false; msg(e.detalhe || 'Não foi possível iniciar a assinatura agora. Tente mais tarde.', true); }
  }
  async function cancelar(b) {
    if (!confirm('Cancelar a assinatura? Você continua no plano até o fim do período já pago e depois volta ao plano grátis.')) return;
    b.disabled = true; msg('Cancelando…');
    try { await chamaWorker('/cancelar'); await carregar(); atualizaBotao(); abrir('conta', 'Assinatura cancelada. Nenhuma nova cobrança será feita.'); }
    catch (e) { b.disabled = false; msg(e.detalhe || 'Não foi possível cancelar agora. Tente mais tarde.', true); }
  }
  /* volta do Mercado Pago: ?assinatura=ok → o worker já recebeu (ou vai receber em instantes) o aviso de pagamento */
  async function retornoPagamento() {
    const q = new URLSearchParams(location.search); if (!q.has('assinatura')) return;
    history.replaceState(null, '', location.pathname);
    if (!user) return;
    toast('Recebemos o retorno do Mercado Pago. Liberando o seu plano…', 4000);
    for (let i = 0; i < 12; i++) { await carregar(); if (assin && assin.status === 'authorized') break; await new Promise((r) => setTimeout(r, 5000)); }
    atualizaBotao();
    toast(assin && assin.status === 'authorized' ? `Plano ${plano().nome} ativo ✓ Obrigado!` : 'O pagamento ainda está em análise. O plano é liberado assim que for aprovado.', 5000);
  }

  btn.addEventListener('click', () => abrir(user ? 'conta' : 'entrar'));
  window.Conta = { saida, podeLote, abrir, plano, get usuario() { return user; } };
})();
