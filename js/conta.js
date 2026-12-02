'use strict';
/* =====================================================================
   ALMATIÊ ART — contas, planos, limites, marca d'água e proteção das imagens
   Arquivo COMPARTILHADO: o Mockup 2D carrega daqui mesmo e o Mockup 3D carrega este mesmo arquivo
   (https://genesisgns91.github.io/Mockup-2D/js/conta.js). Uma conta e uma assinatura valem para os dois.

   Depende de data/planos.js (planos, editados no admin do 2D) e js/conta-config.js (Firebase, admins).

   Firestore (regras em assinaturas/firestore.rules):
     usuarios/{uid}    → { email, nome, criadoEm, aceiteTermos }   (escrito pelo próprio cliente)
     uso/{uid}         → { m202612: 37, d20261202: 4 }  downloads por mês/dia — SOMA do 2D e do 3D
     assinantes/{uid}  → { plano, status, mpId, proximaCobranca, validoAte }   (escrito SÓ pelo worker)

   API (window.AlmatieConta):
     pronto                         Promise resolvida quando o login foi verificado
     estado()                       { ligado, cobrar, usuario, admin, planoId, plano, usoDia, usoMes, marca }
     on(fn)                         avisa quando login/plano/uso mudam; devolve a função para cancelar
     abrir(tela?, aviso?)           janela: 'entrar' | 'conta' | 'planos'
     autorizar(opções)              confere o plano ANTES de gerar um arquivo e já conta o uso
                                    opções: { n:1, nivel:0 (0 livre · 1 PRO · 2 Premium), tipo:'imagem'|'video'|'arquivo', silencioso:false,
                                              contar:true }   (contar:false = só confere, sem gastar)
                                    devolve { ok, marca }   (marca = aplicar a marca d'água)
     saida(blob, opções)            autorizar + marca d'água em imagens. Devolve o blob ou null.
     podeLote(n)                    antes de gerar um ZIP com n imagens
     desenharMarca(ctx, w, h, {pxPorMm}?)   desenha a marca num canvas
     marcaParaFolha(larguraMm, alturaMm)    item pronto para gabaritos em PDF/PNG (Mockup 3D)
     marcarPreview(elemento)        mostra a marca sobre a pré-visualização de quem tem marca no plano
     nivel3d(idDoModelo)            0 livre · 1 PRO · 2 Premium (marcado no admin; 0 sem cobrança ou para o admin)
     liberado(nivel)                o plano de quem está usando libera esse nível?
   ===================================================================== */
(() => {
  if (window.AlmatieConta) return;
  const CFG = window.CONTA_CONFIG || { etapa: 0, planos: {}, ligado: false, cobrar: false };
  const ev = new EventTarget();
  const avisar = () => ev.dispatchEvent(new Event('mudou'));
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = (v) => (+v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const lim = (v) => (v == null || v === '' ? Infinity : +v);
  const mesAtual = () => { const d = new Date(); return 'm' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0'); };
  const diaAtual = () => { const d = new Date(); return 'd' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
  const ADMINS = (CFG.admins || []).map((e) => String(e).toLowerCase());
  const PLANO_ADMIN = { nome: 'Administrador', preco: 0, mes: null, dia: null, acesso: 2, premium: true, marcaDagua: false, lote: true, video: true, itens: [] };
  const MARCA = Object.assign({ texto: 'Almatiê', tamanho: 20, margemMm: 5, opacidade: 0.5 }, CFG.marca || {});

  let auth = null, fs = null, user = null, admin = false, assin = null, usoMes = 0, usoDia = 0, pendente = 0, flushT = null;

  /* ---------------- plano efetivo ---------------- */
  function planoId() {
    if (admin) return '__admin';
    if (assin && CFG.planos[assin.plano]) {
      if (assin.status === 'authorized') return assin.plano;
      if (assin.status === 'cancelled' && assin.validoAte && new Date(assin.validoAte) > new Date()) return assin.plano;  // cancelou: o mês pago continua valendo
    }
    return CFG.planoPadrao;
  }
  const plano = () => (admin ? PLANO_ADMIN : CFG.planos[planoId()] || PLANO_ADMIN);
  const usado = () => usoMes + pendente, usadoDia = () => usoDia + pendente;
  const resta = () => Math.min(lim(plano().mes) - usado(), lim(plano().dia) - usadoDia());
  const exigeMarca = () => !!(CFG.cobrar && !admin && plano().marcaDagua);
  const nomesCom = (campo) => Object.values(CFG.planos).filter((p) => p[campo]).map((p) => p.nome).join(' ou ');
  /* nível de conteúdo que o plano libera: 0 só livres · 1 até PRO · 2 tudo (PRO e Premium) */
  const acesso = (p) => (p.acesso != null ? +p.acesso : p.premium ? 2 : 0);
  const NIVEL = ['livre', 'PRO', '★ Premium'];
  const nomesNivel = (n) => Object.values(CFG.planos).filter((p) => acesso(p) >= n).map((p) => p.nome).join(' ou ');
  function estado() {
    return { ligado: !!CFG.ligado, cobrar: !!CFG.cobrar, usuario: user ? { email: user.email || '', nome: user.displayName || '' } : null, admin, planoId: planoId(), plano: plano(), usoDia: usadoDia(), usoMes: usado(), marca: exigeMarca(), acesso: acesso(plano()) };
  }

  /* ---------------- estilos (iguais nos dois sites) ---------------- */
  const css = `
  .alc-dlg{border:0;padding:0;border-radius:22px;width:min(460px,94vw);max-height:calc(100dvh - 24px);box-shadow:0 30px 80px #2a173550;font:14px/1.45 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#2a2035;background:#fff}
  .alc-dlg[data-tela=planos]{width:min(880px,96vw)}
  .alc-dlg::backdrop{background:#2a173566;backdrop-filter:blur(3px)}
  .alc-dlg *{box-sizing:border-box}
  .alc-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px 18px;border-bottom:1px solid #eee5ee}
  .alc-h b{font:700 19px Georgia,serif;color:#2a2035}
  .alc-b{font:inherit;border:0;border-radius:12px;padding:10px 16px;font-weight:700;cursor:pointer;min-height:42px;background:#f3edf4;color:#5b4668;transition:filter .15s,transform .15s}
  .alc-b:hover{filter:brightness(.97)}.alc-b:active{transform:scale(.98)}.alc-b[disabled]{opacity:.55;cursor:not-allowed}
  .alc-b.pri{background:linear-gradient(135deg,#e34b94,#8d43a5);color:#fff;box-shadow:0 8px 20px #b43e8b33}
  .alc-b.sm{min-height:34px;padding:6px 12px;font-size:13px}
  .alc-av{margin:12px 18px 0;padding:10px 12px;border-radius:12px;background:#fff4dc;color:#7a5200;font-size:13px;font-weight:600}
  .alc-c{padding:16px 18px 18px;display:grid;gap:10px}
  .alc-c input{width:100%;padding:12px;border:1px solid #e3d7e3;border-radius:12px;font:inherit;font-size:16px;color:inherit}
  .alc-g{background:#fff;border:1px solid #dadce0;color:#3c4043;display:flex;align-items:center;justify-content:center;gap:10px}
  .alc-ou{display:flex;align-items:center;gap:10px;color:#8a7d96;font-size:12px}.alc-ou:before,.alc-ou:after{content:"";flex:1;border-top:1px solid #eee5ee}
  .alc-row{display:flex;gap:8px;flex-wrap:wrap}.alc-row .alc-b{flex:1}
  .alc-lk{border:0;background:none;color:#873fa0;text-decoration:underline;font:inherit;font-size:12.5px;justify-self:start;padding:0;cursor:pointer}
  .alc-msg{min-height:1em;margin:0;font-size:12.5px;color:#3f7a3a}.alc-msg.err{color:#b3261e}
  .alc-lg{margin:0;font-size:11.5px;color:#8a7d96}.alc-lg a{color:#873fa0}
  .alc-u b{display:block;font-size:15px}.alc-u small{color:#8a7d96}
  .alc-pl{border:1px solid #eee5ee;border-radius:14px;padding:12px;display:grid;gap:2px}
  .alc-pl span{font-size:11px;color:#8a7d96;text-transform:uppercase;letter-spacing:.06em}.alc-pl b{font:700 20px Georgia,serif;color:#9b2f6f}.alc-pl small{color:#8a7d96}
  .alc-uso{display:grid;gap:6px}.alc-uso-t{display:flex;justify-content:space-between;font-size:13px}.alc-uso small{color:#8a7d96;font-size:12px}
  .alc-bar{height:7px;border-radius:9px;background:#f0e6ef;overflow:hidden}.alc-bar i{display:block;height:100%;background:linear-gradient(90deg,#e34b94,#8d43a5);border-radius:9px}
  .alc-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;padding:16px 18px}
  .alc-card{position:relative;border:1px solid #eee5ee;border-radius:18px;padding:18px 16px 16px;display:flex;flex-direction:column;gap:8px;background:#fff}
  .alc-card.dest{border-color:#e7a5c8;box-shadow:0 14px 34px #d83b8722}.alc-card.atual{background:#fbf6fa}
  .alc-card>b{font:700 18px Georgia,serif}
  .alc-pr{font-size:26px;font-weight:800;color:#9b2f6f}.alc-pr small{font-size:13px;color:#8a7d96;font-weight:600}
  .alc-card ul{margin:0;padding:0 0 0 18px;font-size:13px;color:#4c3d57;flex:1;display:grid;gap:3px;align-content:start}
  .alc-sel{position:absolute;top:-10px;right:14px;background:linear-gradient(135deg,#e34b94,#8d43a5);color:#fff;font-size:11px;font-weight:700;border-radius:99px;padding:3px 10px}
  .alc-tag{align-self:flex-start;font-size:12px;font-weight:700;color:#1f9d5a;background:#e7f6ee;border-radius:99px;padding:4px 10px}
  .alc-toasts{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;display:grid;gap:8px;justify-items:center;pointer-events:none}
  .alc-toast{background:#2a2035;color:#fff;padding:10px 16px;border-radius:12px;font:600 13.5px/1.35 Inter,system-ui,sans-serif;box-shadow:0 10px 30px #0004;max-width:min(92vw,460px);text-align:center;animation:alcIn .25s ease}
  @keyframes alcIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  .alc-marca{position:absolute;pointer-events:none;user-select:none;z-index:30;font-weight:600;font-family:Georgia,"Times New Roman",serif;line-height:1;white-space:nowrap;color:rgba(255,255,255,var(--alc-op));-webkit-text-stroke:var(--alc-st) rgba(0,0,0,calc(var(--alc-op) * .55))}
  .alc-marca[hidden]{display:none}
  html.alc-oculto img,html.alc-oculto canvas,html.alc-oculto video,html.alc-oculto svg image{visibility:hidden!important}
  html.alc-oculto [style*="background-image"]{background-image:none!important}
  html.alc-protegido img,html.alc-protegido canvas,html.alc-protegido video{-webkit-user-drag:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
  @media print{html.alc-protegido body{display:none!important}}
  `;
  if (!document.getElementById('alc-css')) { const s = document.createElement('style'); s.id = 'alc-css'; s.textContent = css; (document.head || document.documentElement).appendChild(s); }

  /* ---------------- avisos ---------------- */
  let toastBox = null;
  function toast(m, ms = 3200) {
    if (!document.body) return;
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'alc-toasts'; toastBox.setAttribute('aria-live', 'polite'); document.body.appendChild(toastBox); }
    const t = document.createElement('div'); t.className = 'alc-toast'; t.textContent = m; toastBox.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  /* =====================================================================
     PROTEÇÃO DAS IMAGENS
     Bloqueia o botão direito, o "segurar o dedo" no celular, arrastar imagens, Ctrl+S, imprimir e a tecla
     Print Screen (todas as imagens somem por 1,5 s e, no Windows, a captura copiada é trocada por um aviso). Nenhum site consegue impedir 100% a
     captura de tela (celular, ferramenta de recorte, foto da tela) — por isso a pré-visualização
     de quem tem marca d'água no plano também mostra a marca. O administrador não tem bloqueio.
     ===================================================================== */
  const protegido = () => !admin;
  const editavel = (el) => el && el.closest && el.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]');
  let avisoT = 0;
  function avisoProtecao(m) { const t = Date.now(); if (t - avisoT < 4000) return; avisoT = t; toast(m || 'Para salvar, use o botão Baixar.'); }
  function protecao() {
    document.documentElement.classList.add('alc-protegido');
    document.addEventListener('contextmenu', (e) => { if (!protegido() || editavel(e.target)) return; e.preventDefault(); avisoProtecao(); }, true);
    document.addEventListener('dragstart', (e) => { if (protegido() && e.target && /^(IMG|CANVAS|VIDEO)$/.test(e.target.tagName)) e.preventDefault(); }, true);
    document.addEventListener('keydown', (e) => {
      if (!protegido() || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = (e.key || '').toLowerCase();
      if (k === 's' || k === 'p') { e.preventDefault(); e.stopPropagation(); avisoProtecao(k === 'p' ? 'A impressão da página está desativada. Use o botão Baixar.' : undefined); }
    }, true);
    let ocultoT = null;
    const print = (e) => {
      if (!protegido() || (e.key !== 'PrintScreen' && e.code !== 'PrintScreen' && e.keyCode !== 44)) return;
      try { if (navigator.clipboard) navigator.clipboard.writeText('Imagem protegida — use o botão Baixar do Almatiê Art.').catch(() => {}); } catch (er) { /* sem permissão */ }
      document.documentElement.classList.add('alc-oculto');           // some com todas as imagens por 1,5 s
      clearTimeout(ocultoT); ocultoT = setTimeout(() => document.documentElement.classList.remove('alc-oculto'), 1500);
      avisoProtecao('Captura de tela desativada. Para salvar, use o botão Baixar.');
    };
    document.addEventListener('keyup', print, true);
    document.addEventListener('keydown', print, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', protecao); else protecao();

  /* =====================================================================
     MARCA D'ÁGUA — padrão: "Almatiê", 20 px numa imagem de 1080 px (tamanho de post), a 5 mm da
     borda, no canto inferior direito, letras translúcidas. Em imagens maiores a marca cresce na mesma
     proporção, para ficar igual vista na tela. Ajustável no admin (Planos e cobranças).
     Nos gabaritos de impressão (medidas reais) vale a medida física: 20 px de tela ≈ 5,3 mm de altura.
     ===================================================================== */
  const PX_POR_MM_TELA = 96 / 25.4;
  function medidasMarca(w, h, pxPorMm) {
    if (pxPorMm) return { fonte: MARCA.tamanho * pxPorMm / PX_POR_MM_TELA, margem: MARCA.margemMm * pxPorMm };
    const esc = Math.max(0.35, Math.min(w, h) / 1080);
    return { fonte: MARCA.tamanho * esc, margem: MARCA.margemMm * PX_POR_MM_TELA * esc };
  }
  const opac = () => Math.max(0.05, Math.min(1, +MARCA.opacidade || 0.5));
  function desenharMarca(ctx, w, h, opt) {
    const { fonte, margem } = medidasMarca(w, h, opt && opt.pxPorMm), op = opac();
    ctx.save();
    ctx.font = `600 ${fonte}px Georgia, "Times New Roman", serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, fonte / 12);
    ctx.strokeStyle = `rgba(0,0,0,${op * 0.55})`; ctx.strokeText(MARCA.texto, w - margem, h - margem);
    ctx.fillStyle = `rgba(255,255,255,${op})`; ctx.fillText(MARCA.texto, w - margem, h - margem);
    ctx.restore();
  }
  async function marcarBlob(blob) {
    const img = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); if (img.close) img.close();
    desenharMarca(g, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, /jpe?g|webp/.test(blob.type) ? blob.type : 'image/png', 0.95));
  }
  /* item para os gabaritos (medidas em mm): o exportador do 3D chama bake(wpx, hpx, dpi) */
  function marcaParaFolha(larguraMm, alturaMm) {
    const m = document.createElement('canvas').getContext('2d'), fontMm = MARCA.tamanho / PX_POR_MM_TELA;
    m.font = '600 100px Georgia, "Times New Roman", serif';
    const wMm = (m.measureText(MARCA.texto).width / 100) * fontMm * 1.06 + fontMm * 0.3, hMm = fontMm * 1.35;
    const x = larguraMm - MARCA.margemMm - wMm, y = alturaMm - MARCA.margemMm - hMm;
    return {
      id: '__marca', x, y, w: wMm, h: hMm, rotated: false,
      bake(wpx, hpx, dpi) {
        const c = document.createElement('canvas'); c.width = wpx; c.height = hpx;
        const ppm = dpi / 25.4, g = c.getContext('2d');
        g.translate(-x * ppm, -y * ppm);                       // desenha como se fosse a folha inteira
        desenharMarca(g, larguraMm * ppm, alturaMm * ppm, { pxPorMm: ppm });
        return c;
      },
    };
  }
  /* marca por cima da pré-visualização (só para quem tem marca d'água no plano) */
  function marcarPreview(el) {
    if (!el) return () => {};
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const d = document.createElement('div'); d.className = 'alc-marca'; d.textContent = MARCA.texto; d.setAttribute('aria-hidden', 'true'); el.appendChild(d);
    const atualiza = () => {
      d.hidden = !exigeMarca(); if (d.hidden) return;
      const r = el.getBoundingClientRect(), { fonte, margem } = medidasMarca(r.width, r.height);
      d.style.fontSize = fonte + 'px'; d.style.right = margem + 'px'; d.style.bottom = margem + 'px';
      d.style.setProperty('--alc-op', opac()); d.style.setProperty('--alc-st', Math.max(0.5, fonte / 22) + 'px');
    };
    const ro = window.ResizeObserver ? new ResizeObserver(atualiza) : null; if (ro) ro.observe(el);
    ev.addEventListener('mudou', atualiza); atualiza();
    return () => { if (ro) ro.disconnect(); ev.removeEventListener('mudou', atualiza); d.remove(); };
  }

  /* =====================================================================
     FIREBASE (só quando as contas estão ligadas no admin)
     ===================================================================== */
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const addScript = (src) => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  const pronto = !CFG.ligado ? Promise.resolve() : (async () => {
    if (!window.firebase || !firebase.firestore) for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) await addScript(SDK + f);
    const app = (firebase.apps || []).find((a) => a.name === 'almatie-conta') || firebase.initializeApp(CFG.firebase, 'almatie-conta');
    auth = app.auth(); fs = app.firestore();
    await new Promise((ok) => {
      let primeira = true;
      auth.onAuthStateChanged(async (u) => {
        user = u; assin = null; usoMes = usoDia = 0;
        admin = !!(u && u.email && ADMINS.includes(u.email.toLowerCase()) && (u.emailVerified || (u.providerData || []).some((p) => p && p.providerId === 'google.com')));
        if (u) await carregar();
        avisar();
        if (primeira) { primeira = false; ok(); }
      });
    });
    retornoPagamento();
  })().catch((e) => { console.error('conta:', e); });

  async function carregar() {
    const uid = user.uid;
    try {
      const [ud, ad, sd] = await Promise.all([fs.doc('usuarios/' + uid).get(), fs.doc('assinantes/' + uid).get(), fs.doc('uso/' + uid).get()]);
      if (!ud.exists) await fs.doc('usuarios/' + uid).set({ email: user.email || '', nome: user.displayName || '', criadoEm: firebase.firestore.FieldValue.serverTimestamp(), aceiteTermos: firebase.firestore.FieldValue.serverTimestamp() });
      assin = ad.exists ? ad.data() : null;
      const uso = sd.exists ? sd.data() : {}; usoMes = uso[mesAtual()] || 0; usoDia = uso[diaAtual()] || 0;
    } catch (e) { console.warn('conta: leitura', e); }
  }

  /* contagem de uso: agrupa as gravações para gastar pouco da cota grátis do Firestore */
  function contar(n) { if (!user || !n || admin) return; pendente += n; clearTimeout(flushT); flushT = setTimeout(flush, 2500); avisar(); }
  async function flush() {
    if (!user || !pendente) return;
    const n = pendente; pendente = 0;
    const inc = firebase.firestore.FieldValue.increment(n);
    try { await fs.doc('uso/' + user.uid).set({ [mesAtual()]: inc, [diaAtual()]: inc }, { merge: true }); usoMes += n; usoDia += n; }
    catch (e) { pendente += n; }
    avisar();
  }
  addEventListener('pagehide', flush);

  /* =====================================================================
     PORTA DE SAÍDA: todo arquivo que o cliente leva passa por aqui (2D e 3D)
     ===================================================================== */
  async function autorizar(opcoes) {
    const o = Object.assign({ n: 1, premium: false, nivel: null, tipo: 'imagem', silencioso: false, contar: true }, opcoes);
    const nv = o.nivel != null ? +o.nivel : o.premium ? 2 : 0;
    const conta = (n) => { if (o.contar) contar(n); };
    await pronto;
    if (!CFG.ligado || admin) return { ok: true, marca: false };
    if (!CFG.cobrar) { conta(o.n); return { ok: true, marca: false }; }         // etapa 1: só conta
    if (!user) { if (!o.silencioso) abrir('entrar', 'Entre (é grátis) para baixar.'); return { ok: false }; }
    const p = plano();
    if (nv > acesso(p)) { if (!o.silencioso) abrir('planos', `${nv === 2 ? '★' : ''} Este conteúdo é ${NIVEL[nv].replace('★ ', '')}. Faz parte do plano ${nomesNivel(nv)}.`.trim()); return { ok: false }; }
    if (o.tipo === 'video' && !p.video) { if (!o.silencioso) abrir('planos', 'Vídeos fazem parte do plano ' + nomesCom('video') + '.'); return { ok: false }; }
    if (o.n > resta()) {
      if (!o.silencioso) abrir('planos', lim(p.dia) - usadoDia() < o.n ? `Você já usou os ${p.dia} downloads de hoje do plano ${p.nome}. Amanhã tem mais — ou conheça os planos.` : `Você já usou os ${p.mes} downloads do plano ${p.nome} neste mês.`);
      return { ok: false };
    }
    conta(o.n);
    return { ok: true, marca: !!p.marcaDagua };
  }
  async function saida(blob, opcoes) {
    if (!blob) return null;
    const r = await autorizar(opcoes);
    if (!r.ok) return null;
    return r.marca && /^image\//.test(blob.type) ? marcarBlob(blob) : blob;
  }
  async function podeLote(n) {
    await pronto;
    if (!CFG.ligado || admin || !CFG.cobrar) return true;
    if (!user) { abrir('entrar', 'Entre para baixar em lote.'); return false; }
    if (!plano().lote) { abrir('planos', 'Baixar em lote (ZIP) faz parte do plano ' + nomesCom('lote') + '.'); return false; }
    const r = resta();
    if (r <= 0) { abrir('planos', 'Você já usou todos os downloads disponíveis agora no seu plano.'); return false; }
    if (n > r && !confirm(`Seu plano tem ${r} download(s) disponíveis agora. Gerar os primeiros ${r}?`)) return false;
    return true;
  }
  /* nível de um modelo 3D (0 livre · 1 PRO · 2 Premium). Com as cobranças desligadas ou para o admin, tudo é 0. */
  const nivel3d = (id) => (!CFG.cobrar || admin ? 0 : (CFG.premium3d || []).includes(id) ? 2 : (CFG.pro3d || []).includes(id) ? 1 : 0);
  const premium3d = (id) => nivel3d(id) > 0;
  const liberado = (n) => acesso(plano()) >= n;

  /* =====================================================================
     JANELA DA CONTA: entrar, minha conta, planos
     ===================================================================== */
  let dlg = null;
  const msgErro = (e) => ({
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'Senha incorreta.', 'auth/user-not-found': 'Não existe conta com este e-mail. Use "Criar conta".',
    'auth/email-already-in-use': 'Este e-mail já tem conta. Use "Entrar".', 'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/invalid-email': 'E-mail inválido.', 'auth/popup-closed-by-user': 'A janela do Google foi fechada.', 'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
    'auth/unauthorized-domain': 'Este endereço do site ainda não foi autorizado no Firebase.', 'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups e tente de novo.',
  }[e && e.code] || (e && e.detalhe) || 'Não foi possível concluir. Tente de novo.');
  const msg = (t, erro) => { const m = dlg && dlg.querySelector('.alc-msg'); if (m) { m.textContent = t; m.classList.toggle('err', !!erro); } };
  const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  async function abrir(tela, aviso) {
    if (!CFG.ligado) return;
    await pronto;
    if (!auth) { toast('Não foi possível conectar à sua conta agora. Tente mais tarde.'); return; }
    tela = tela || 'conta';
    if (!user && tela !== 'planos') tela = 'entrar';
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'alc-dlg'; document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); else clique(e); });
    }
    const termos = `<a href="${escH(CFG.termos)}" target="_blank" rel="noopener">Termos de uso</a> e a <a href="${escH(CFG.privacidade)}" target="_blank" rel="noopener">Política de privacidade</a>`;
    const topo = (t) => `<div class="alc-h"><b>${t}</b><button class="alc-b sm" type="button" data-c="fechar">Fechar</button></div>${aviso ? `<div class="alc-av">${escH(aviso)}</div>` : ''}`;
    let h = '';
    if (tela === 'entrar') {
      h = topo('Entrar no Almatiê Art') + `<div class="alc-c">
        <button class="alc-b alc-g" type="button" data-c="google">${G}Continuar com Google</button>
        <div class="alc-ou"><span>ou com e-mail</span></div>
        <input class="alc-email" type="email" autocomplete="email" placeholder="seu@email.com">
        <input class="alc-senha" type="password" autocomplete="current-password" placeholder="Senha (mínimo 6 caracteres)">
        <div class="alc-row"><button class="alc-b pri" type="button" data-c="entrar">Entrar</button><button class="alc-b" type="button" data-c="criar">Criar conta</button></div>
        <button class="alc-lk" type="button" data-c="esqueci">Esqueci a senha</button>
        <p class="alc-msg"></p>
        <p class="alc-lg">Uma conta vale para os mockups 2D e 3D. Ao continuar, você concorda com os ${termos}.</p></div>`;
    } else if (tela === 'conta') {
      const p = plano(), lm = lim(p.mes), ld = lim(p.dia), u = usado();
      const pct = isFinite(ld) ? Math.min(100, Math.round(usadoDia() / ld * 100)) : isFinite(lm) ? Math.min(100, Math.round(u / lm * 100)) : 0;
      const st = assin && !admin ? ({ authorized: 'ativa', pending: 'aguardando pagamento', paused: 'pausada', cancelled: 'cancelada' }[assin.status] || assin.status) : null;
      const quase = user.email && ADMINS.includes(user.email.toLowerCase()) && !admin;
      const usoTxt = !CFG.cobrar || admin
        ? `<div class="alc-uso"><div class="alc-uso-t"><span>Downloads neste mês</span><b>${u}</b></div><small>${admin ? 'Conta de administrador: acesso livre a tudo, sem limites, sem marca d’água e sem bloqueios.' : 'No período de lançamento, tudo é liberado e gratuito.'}</small></div>`
        : `<div class="alc-uso">${isFinite(ld) ? `<div class="alc-uso-t"><span>Downloads hoje</span><b>${usadoDia()} de ${ld}</b></div>` : ''}<div class="alc-uso-t"><span>Downloads neste mês</span><b>${isFinite(lm) ? u + ' de ' + lm : u + (isFinite(ld) ? '' : ' · ilimitado')}</b></div>${isFinite(lm) || isFinite(ld) ? `<div class="alc-bar"><i style="width:${pct}%"></i></div>` : ''}</div>`;
      h = topo('Minha conta') + `<div class="alc-c">
        <div class="alc-u"><b>${escH(user.displayName || user.email)}</b>${user.displayName ? `<small>${escH(user.email || '')}</small>` : ''}</div>
        <div class="alc-pl"><span>Plano atual</span><b>${escH(p.nome)}</b>${st ? `<small>Assinatura ${escH(st)}${assin.status === 'authorized' && assin.proximaCobranca ? ' · próxima cobrança ' + new Date(assin.proximaCobranca).toLocaleDateString('pt-BR') : ''}${assin.status === 'cancelled' && assin.validoAte ? ' · plano válido até ' + new Date(assin.validoAte).toLocaleDateString('pt-BR') : ''}</small>` : ''}</div>
        ${quase ? '<div class="alc-av" style="margin:0">Para liberar o acesso de administrador, entre com o Google ou confirme o seu e-mail.</div>' : ''}
        ${usoTxt}
        <div class="alc-row">${CFG.cobrar && !admin ? `<button class="alc-b pri" type="button" data-c="planos">${planoId() === CFG.planoPadrao ? 'Ver planos' : 'Mudar de plano'}</button>` : ''}
        ${assin && assin.status === 'authorized' && CFG.worker && !admin ? '<button class="alc-b" type="button" data-c="cancelar">Cancelar assinatura</button>' : ''}
        <button class="alc-b" type="button" data-c="sair">Sair</button></div>
        <p class="alc-msg"></p></div>`;
    } else {
      const atual = planoId();
      h = topo('Planos Almatiê Art') + `<div class="alc-cards">${Object.entries(CFG.planos).map(([id, p]) => `
        <div class="alc-card${p.destaque ? ' dest' : ''}${id === atual ? ' atual' : ''}">${p.destaque ? '<span class="alc-sel">Mais escolhido</span>' : ''}
          <b>${escH(p.nome)}</b><div class="alc-pr">${p.preco ? brl(p.preco) + '<small>/mês</small>' : 'Grátis'}</div>
          <ul>${(p.itens || []).map((x) => `<li>${escH(x)}</li>`).join('')}</ul>
          ${id === atual ? '<span class="alc-tag">Seu plano</span>' : p.preco ? `<button class="alc-b pri" type="button" data-c="assinar" data-p="${escH(id)}"${CFG.worker ? '' : ' disabled title="Em breve"'}>Assinar</button>` : ''}
        </div>`).join('')}</div>
        <p class="alc-lg" style="padding:0 18px 6px">Uma assinatura vale para os mockups 2D e 3D. Pagamento mensal pelo Mercado Pago; cancele quando quiser em "Minha conta". ${termos}.</p><p class="alc-msg" style="padding:0 18px 14px"></p>`;
    }
    dlg.innerHTML = h; dlg.dataset.tela = tela;
    if (!dlg.open) dlg.showModal();
  }

  async function clique(e) {
    const b = e.target.closest('[data-c]'); if (!b) return;
    const c = b.dataset.c, val = (s) => ((dlg.querySelector(s) || {}).value || '').trim(), senha = () => (dlg.querySelector('.alc-senha') || {}).value || '';
    try {
      if (c === 'fechar') dlg.close();
      else if (c === 'google') { msg('Abrindo o Google…'); await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' })); await depoisEntrar(); }
      else if (c === 'entrar') { msg('Entrando…'); await auth.signInWithEmailAndPassword(val('.alc-email'), senha()); await depoisEntrar(); }
      else if (c === 'criar') { msg('Criando a sua conta…'); const r = await auth.createUserWithEmailAndPassword(val('.alc-email'), senha()); try { await r.user.sendEmailVerification(); } catch (er) { /* opcional */ } await depoisEntrar(); }
      else if (c === 'esqueci') { if (!val('.alc-email')) return msg('Digite o seu e-mail acima e toque em "Esqueci a senha".', true); await auth.sendPasswordResetEmail(val('.alc-email')); msg('Enviamos um link para redefinir a senha. Veja o seu e-mail.'); }
      else if (c === 'sair') { await flush(); await auth.signOut(); dlg.close(); toast('Você saiu da conta.'); }
      else if (c === 'planos') abrir('planos');
      else if (c === 'assinar') await assinar(b.dataset.p, b);
      else if (c === 'cancelar') await cancelar(b);
    } catch (err) { msg(msgErro(err), true); }
  }
  async function depoisEntrar() {
    for (let i = 0; i < 40 && !user; i++) await new Promise((r) => setTimeout(r, 100));
    dlg.close(); toast(admin ? 'Bem-vindo! Acesso de administrador ativo. ✓' : 'Bem-vindo(a)! ✓');
  }

  /* ---------------- assinatura no Mercado Pago (via worker) ---------------- */
  async function chamaWorker(rota, corpo) {
    const tk = await user.getIdToken();
    const r = await fetch(CFG.worker.replace(/\/$/, '') + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(corpo || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.erro || 'falha'), { detalhe: j.erro });
    return j;
  }
  async function assinar(id, b) {
    if (!user) return abrir('entrar', 'Entre primeiro para assinar.');
    b.disabled = true; msg('Abrindo o Mercado Pago…');
    try { const j = await chamaWorker('/assinar', { plano: id, voltar: location.origin + location.pathname }); location.href = j.url; }
    catch (e) { b.disabled = false; msg(e.detalhe || 'Não foi possível iniciar a assinatura agora. Tente mais tarde.', true); }
  }
  async function cancelar(b) {
    if (!confirm('Cancelar a assinatura? Você continua com o plano até o fim do período já pago e não haverá novas cobranças.')) return;
    b.disabled = true; msg('Cancelando…');
    try { await chamaWorker('/cancelar'); await carregar(); avisar(); abrir('conta', 'Assinatura cancelada. Nenhuma nova cobrança será feita.'); }
    catch (e) { b.disabled = false; msg(e.detalhe || 'Não foi possível cancelar agora. Tente mais tarde.', true); }
  }
  async function retornoPagamento() {
    const q = new URLSearchParams(location.search); if (!q.has('assinatura')) return;
    q.delete('assinatura'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    if (!user) return;
    toast('Recebemos o retorno do Mercado Pago. Liberando o seu plano…', 4000);
    for (let i = 0; i < 12; i++) { await carregar(); if (assin && assin.status === 'authorized') break; await new Promise((r) => setTimeout(r, 5000)); }
    avisar();
    toast(assin && assin.status === 'authorized' ? `Plano ${plano().nome} ativo ✓ Obrigado!` : 'O pagamento ainda está em análise. O plano é liberado assim que for aprovado.', 5000);
  }

  const on = (fn) => { const h = () => fn(estado()); ev.addEventListener('mudou', h); return () => ev.removeEventListener('mudou', h); };
  window.AlmatieConta = { pronto, estado, on, abrir, autorizar, saida, podeLote, desenharMarca, marcaParaFolha, marcarPreview, premium3d, nivel3d, liberado, toast, versao: 3 };
  window.dispatchEvent(new Event('almatie-conta'));
})();
