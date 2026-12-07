'use strict';
/* Editor de cenários e máscaras (área do administrador) */
(() => {
  const $ = (id) => document.getElementById(id), C = window.ADMIN_CONFIG, p2 = (n) => String(n).padStart(2, '0'), O = MaskOps;
  const TIPOS = { masculina: 'Camiseta masculina', feminina: 'Camiseta feminina', ecobag: 'Ecobag', dupla: 'Dupla', caneca: 'Caneca' };
  const TEMAS = { natal: 'Natal', pascoa: 'Páscoa', aniversario: 'Aniversário', anonovo: 'Ano Novo', amor: 'Amor e Mães', halloween: 'Halloween', infantil: 'Infantil', cinema: 'Cinema', gamer: 'Gamer', mistico: 'Zen e Místico', musica: 'Reggae e Música', verao: 'Ar livre e Verão', casa: 'Casa e Aconchego', escritorio: 'Escritório', moda: 'Moda e Executivo', livre: 'Fundo livre' };
  const OPT_G = { gloss: .02, sheen: .03, hi: [1.55, 2.0], tom: .2, contraste: .6 }, OPT_C = { gloss: .9, sheen: .045, hi: [1.9, 2.6], sat: [.3, .55] };
  function toast(msg, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; $('toasts').appendChild(t); setTimeout(() => t.remove(), err ? 5200 : 2600); }
  const loadImg = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Não abriu ' + src)); i.src = src; });
  const blobURL = new Map(); const urlOf = (k, b) => { if (!b) return null; const o = blobURL.get(k); if (o && o.b === b) return o.u; if (o) URL.revokeObjectURL(o.u); const u = URL.createObjectURL(b); blobURL.set(k, { b, u }); return u; };

  /* ================= catálogo (base do site + rascunhos) ================= */
  const BASE = [
    ...CENARIOS.map((c) => ({ key: 'g:' + c.id, kind: 'g', id: c.id, nome: c.nome, tipo: c.tipo, zona: c.zona, ref: c.ref, dobra: c.dobra, escuro: c.escuro,
      recorte: !!c.recorte, fundos: c.fundos || null, v: c.v || 0, src: `../assets/cena-${p2(c.id)}.webp` + (c.v ? '?v=' + c.v : ''), thumb: `../assets/thumbs/cena-${p2(c.id)}.webp` + (c.v ? '?v=' + c.v : ''), mask: `../assets/mascaras/cena-${p2(c.id)}.webp` + (c.v ? '?v=' + c.v : '') })),
    ...Object.entries(CANECAS_SCENES).map(([k, s]) => {
      const vq = s.v ? '?v=' + s.v : '', fo = s.fundoOriginal || null;
      return { key: 'c:' + k, kind: 'c', id: k, nome: s.name, tipo: 'caneca', mugs: s.mugs, tema: (CANECAS_META[k] || {}).theme, v: s.v || 0,
        nativaSemFundo: !!s.cutout && !fo, fundoOriginal: fo, recorteSrc: fo ? '../' + s.src + vq : null,
        src: '../' + (fo || s.src) + vq, thumb: '../' + ((CANECAS_META[k] || {}).thumb || s.src),
        mask: '../' + (s.mask || s.src.replace('assets/canecas/', 'assets/canecas/mascaras/').replace(/\.\w+$/, '.webp')) + vq };
    }),
  ];
  let drafts = new Map();
  const scene = (key) => { const b = BASE.find((x) => x.key === key), d = drafts.get(key); if (!b && !d) return null; return { ...(b || {}), ...(d || {}), base: b || null, draft: d || null }; };
  const allScenes = () => { const keys = new Set([...BASE.map((b) => b.key), ...drafts.keys()]); return [...keys].map(scene).filter(Boolean); };
  const nextId = () => Math.max(0, ...CENARIOS.map((c) => c.id), ...[...drafts.values()].filter((d) => d.isNew).map((d) => d.id)) + 1;

  /* ================= lista ================= */
  const FILTROS = [['todos', 'Todos'], ['prio', 'Prioritários'], ['cam', 'Camisetas'], ['eco', 'Ecobags'], ['can', 'Canecas'], ['alt', 'Alterados'], ['nov', 'Novos'], ['ocu', 'Ocultas'], ['pro', 'PRO'], ['pre', 'Premium']];
  let filtro = 'prio', busca = '';
  $('filtros').innerHTML = FILTROS.map(([k, n]) => `<button type="button" data-f="${k}" class="${k === filtro ? 'on' : ''}">${n}</button>`).join('');
  $('filtros').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filtro = b.dataset.f; [...$('filtros').children].forEach((x) => x.classList.toggle('on', x === b)); renderList(); };
  $('busca').oninput = (e) => { busca = e.target.value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); renderList(); };
  function passa(s) {
    if (busca && !(s.nome + ' ' + s.id + ' ' + (s.tema || '')).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(busca)) return false;
    switch (filtro) {
      case 'prio': return s.kind === 'g' && !s.isNew && C.prioritarios.includes(s.id);
      case 'cam': return ['masculina', 'feminina', 'dupla'].includes(s.tipo);
      case 'eco': return s.tipo === 'ecobag';
      case 'can': return s.kind === 'c';
      case 'alt': return !!s.draft;
      case 'nov': return !!s.isNew;
      case 'ocu': return oculta(s);
      case 'pro': return nivel(s) === 1;
      case 'pre': return nivel(s) === 2;
      default: return true;
    }
  }
  /* ================= vitrine do site: ordem das miniaturas, cenas ocultas e cenas premium =================
     Tudo vai para data/vitrine.js. Alterações ficam pendentes neste navegador até "Publicar no site". */
  const chaveSite = (s) => (s.kind === 'g' ? 'g' + p2(s.id) : s.id);
  const ordemPadrao = () => allScenes().sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'g' ? -1 : 1) || (a.kind === 'g' ? a.id - b.id : ((CANECAS_META[a.id] || {}).order || 1e6) - ((CANECAS_META[b.id] || {}).order || 1e6))).map(chaveSite);
  const VIT_KEY = 'almatie-admin-vitrine';
  const VPUB = {                                              // o que está publicado no site agora
    ordem: typeof ORDEM !== 'undefined' && ORDEM.length ? ORDEM : null,
    ocultas: typeof OCULTAS !== 'undefined' ? OCULTAS : [],
    pro: typeof PRO !== 'undefined' ? PRO : [],
    premium: typeof PREMIUM !== 'undefined' ? PREMIUM : [],
  };
  let vitPend = null; try { vitPend = JSON.parse(localStorage.getItem(VIT_KEY) || localStorage.getItem('almatie-admin-ordem') || 'null'); if (Array.isArray(vitPend)) vitPend = { ordem: vitPend }; } catch (e) { vitPend = null; }
  const vit = (k) => (vitPend && vitPend[k]) || VPUB[k];
  const ordemAtual = () => vit('ordem') || ordemPadrao();
  const oculta = (s) => vit('ocultas').includes(chaveSite(s));
  /* nível do conteúdo: 0 livre · 1 PRO · 2 Premium */
  const nivel = (s) => (vit('premium').includes(chaveSite(s)) ? 2 : vit('pro').includes(chaveSite(s)) ? 1 : 0);
  const NIVEL_NOME = ['livre para todos', 'PRO', '★ Premium'];
  function ciclaNivel(s) {
    const k = chaveSite(s), n = (nivel(s) + 1) % 3;
    vitPend = { ...(vitPend || {}), pro: vit('pro').filter((x) => x !== k).concat(n === 1 ? [k] : []), premium: vit('premium').filter((x) => x !== k).concat(n === 2 ? [k] : []) };
    salvaVit('premium', vitPend.premium);
    toast(n ? `Agora é ${NIVEL_NOME[n]}. Publique para valer.` : 'Agora é livre para todos. Publique para valer.');
  }
  function salvaVit(campo, valor) {
    vitPend = { ...(vitPend || {}), [campo]: valor };
    try { localStorage.setItem(VIT_KEY, JSON.stringify(vitPend)); localStorage.removeItem('almatie-admin-ordem'); } catch (e) { /* sem armazenamento: fica só nesta sessão */ }
    contarPendentes(); renderList();
  }
  function alterna(campo, s) {
    const k = chaveSite(s), l = vit(campo).filter((x) => x !== k); if (l.length === vit(campo).length) l.push(k);
    salvaVit(campo, l);
    const on = l.includes(k);
    toast(on ? '🙈 Oculto no site (não foi apagado). Publique para valer.' : '👁 Volta a aparecer no site. Publique para valer.');
  }
  function posicoes() { const o = ordemAtual(), p = new Map(o.map((k, i) => [k, i])), d = ordemPadrao(); d.forEach((k, i) => { if (!p.has(k)) p.set(k, 1e6 + i); }); return p; }
  const salvaOrdem = (o) => salvaVit('ordem', o);
  function moverNaOrdem(de, para, depois) {
    const p = posicoes(), o = [...p.keys()].sort((a, b) => p.get(a) - p.get(b)).filter((k) => k !== de), i = o.indexOf(para);
    if (i < 0) return; o.splice(depois ? i + 1 : i, 0, de); salvaOrdem(o);
  }
  $('ordemPadrao').onclick = () => { if (!confirm('Voltar a ordem das miniaturas para a padrão (camisetas e ecobags pelo número, depois canecas)?')) return; salvaOrdem(ordemPadrao()); toast('Ordem padrão aplicada. Publique para levar ao site.'); };
  function arquivoVitrine() {
    const ok = new Set(allScenes().filter((s) => !s.deleted).map(chaveSite)), P = posicoes();
    const o = [...P.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k).filter((k) => ok.has(k));
    const so = (l) => JSON.stringify(l.filter((k) => ok.has(k)));
    return `/* Vitrine do site — gerado pelo admin (não precisa editar à mão).
   ORDEM: ordem das miniaturas (arraste no admin). OCULTAS: cenas que não aparecem no site, mas não foram apagadas.
   PRO e PREMIUM: níveis das cenas (só valem com as cobranças ligadas). Cada plano diz até que nível libera.
   Chaves: "g05" = cenário 05 de camiseta/ecobag; os demais nomes = cenários de caneca. */
const ORDEM=${JSON.stringify(o)};
const OCULTAS=${so(vit('ocultas'))};
const PRO=${so(vit('pro'))};
const PREMIUM=${so(vit('premium'))};
`;
  }
  let arrastaKey = null;
  $('lista').addEventListener('dragstart', (e) => { const b = e.target.closest('.it'); if (!b) return; arrastaKey = b.dataset.k; b.classList.add('arrastando'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', arrastaKey); });
  $('lista').addEventListener('dragend', () => { arrastaKey = null; $('lista').querySelectorAll('.arrastando,.antes,.depois').forEach((x) => x.classList.remove('arrastando', 'antes', 'depois')); });
  const ladoDrop = (e, b) => { const r = b.getBoundingClientRect(); return e.clientX > r.left + r.width / 2; };
  $('lista').addEventListener('dragover', (e) => {
    const b = e.target.closest('.it'); if (!b || !arrastaKey) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    $('lista').querySelectorAll('.antes,.depois').forEach((x) => x.classList.remove('antes', 'depois'));
    if (b.dataset.k !== arrastaKey) b.classList.add(ladoDrop(e, b) ? 'depois' : 'antes');
  });
  $('lista').addEventListener('drop', (e) => {
    const b = e.target.closest('.it'); if (!b || !arrastaKey) return; e.preventDefault();
    if (b.dataset.k !== arrastaKey) { const s1 = scene(arrastaKey), s2 = scene(b.dataset.k); if (s1 && s2) moverNaOrdem(chaveSite(s1), chaveSite(s2), ladoDrop(e, b)); }
  });

  function renderList() {
    const P = posicoes(), L = allScenes().filter(passa).sort((a, b) => P.get(chaveSite(a)) - P.get(chaveSite(b)));
    $('lista').innerHTML = L.map((s) => {
      const th = s.draft && s.draft.thumbBlob ? urlOf('t' + s.key, s.draft.thumbBlob) : s.thumb;
      const st = s.draft && s.draft.pendente === false ? '<span class="st pub">✓ publicado</span>' : s.deleted ? '<span class="st x">excluir</span>' : s.isNew ? '<span class="st nv">novo</span>' : s.draft ? '<span class="st dr">● não publicado</span>' : '';
      const oc = oculta(s), nv = nivel(s);
      const acoes = `<span class="acs"><span role="button" tabindex="-1" data-acao="ocultas" class="ac${oc ? ' on' : ''}" title="${oc ? 'Oculto no site — clique para mostrar de novo' : 'Ocultar do site sem apagar'}">${oc ? '🙈' : '👁'}</span><span role="button" tabindex="-1" data-acao="nivel" class="ac nv${nv}" title="Nível: ${NIVEL_NOME[nv]} — clique para trocar (livre → PRO → ★ Premium)">${['★', 'PRO', '★'][nv]}</span></span>`;
      return `<button type="button" draggable="true" class="it${E.key === s.key ? ' on' : ''}${s.deleted ? ' del' : ''}${oc ? ' oculta' : ''}${nv ? ' premium' : ''}" data-k="${s.key}" title="${s.nome}${oc ? ' (oculto no site)' : ''}"><img loading="lazy" src="${th}" alt="">${st}${acoes}<span class="lb">${s.kind === 'g' ? '#' + s.id + ' · ' : ''}${s.nome.replace(/^(Camiseta (masculina|feminina)|Ecobag|Dupla) · /, '')}</span></button>`;
    }).join('') || '<p class="hint" style="grid-column:1/-1">Nada neste filtro.</p>';
  }
  $('lista').onclick = async (e) => { const b = e.target.closest('.it'); if (!b) return;
    const ac = e.target.closest('[data-acao]'); if (ac) { e.stopPropagation(); const s = scene(b.dataset.k); if (s) { if (ac.dataset.acao === 'nivel') ciclaNivel(s); else alterna(ac.dataset.acao, s); } return; }
    if (E.dirty && !confirm('Há alterações não salvas neste cenário. Trocar mesmo assim?')) return; await abrir(b.dataset.k); };

  /* ================= estado do editor ================= */
  const E = { key: null };
  let tool = 'pos', view = 'over', cor = '#1c8a4b', hist = [], hi = -1;

  function busy(on, msg, p) { $('busy').hidden = !on; if (msg) $('busyMsg').textContent = msg; $('busyBar').style.width = (p == null ? 0 : Math.round(p * 100)) + '%'; $('busyBar').parentElement.style.visibility = p == null ? 'hidden' : 'visible'; }

  async function imagemDe(s) {
    if (s.draft && s.draft.imageBlob) return loadImg(urlOf('i' + s.key, s.draft.imageBlob));
    return loadImg(s.src);
  }
  async function abrir(key) {
    const s = scene(key); if (!s) return;
    busy(true, 'Abrindo o cenário…');
    try {
      const vq = s.v ? '?v=' + s.v : '';
      const cut = !s.recorte ? null : s.draft && s.draft.cutBlob ? await loadImg(urlOf('k' + key, s.draft.cutBlob)) : await loadImg(`../assets/recortes/cena-${p2(s.id)}.png${vq}`);
      const img = cut || await imagemDe(s), W = img.naturalWidth, H = img.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      Object.assign(E, { key, sc: s, img: c, W, H, D: g.getImageData(0, 0, W, H).data, fab: null, autoPts: [], manPts: (s.draft && s.draft.manPts) || [], sam: null, auto: null,
        addL: new Uint8Array(W * H), delL: new Uint8Array(W * H), alpha: new Uint8Array(W * H), sugs: [], zona: s.zona ? s.zona.slice() : null, dirty: false, origem: 'nenhuma',
        imageBlob: (s.draft && s.draft.imageBlob) || null, thumbBlob: (s.draft && s.draft.thumbBlob) || null, ver: (s.draft && s.draft.imgVer) || 'orig', samPronto: false, review: null });
      E.camada = 'mascara'; E.rc = null; E.mugRecorte = null; E.mugRecMudou = false; $('panel').classList.remove('rc');
      E.mugs = s.kind === 'c' ? JSON.parse(JSON.stringify(s.mugs || [])) : null; E.mugSel = 0; E.mugsMudou = false; mugHist = []; $('mugUndo').disabled = true;
      E.alphaNova = null;                                       // caneca nova enviada sem fundo: a máscara fica presa ao recorte
      if (s.kind === 'c' && s.cutoutNova) { E.alphaNova = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) E.alphaNova[i] = E.D[i * 4 + 3] > 127 ? 1 : 0; }
      if (s.kind === 'c' && (s.draft && s.draft.mugCutBlob || s.recorteSrc)) {      // caneca já separada do fundo: carrega o recorte
        const ci = await loadImg(s.draft && s.draft.mugCutBlob ? urlOf('u' + key, s.draft.mugCutBlob) : s.recorteSrc).catch(() => null);
        if (ci) { const cc = document.createElement('canvas'); cc.width = W; cc.height = H; const cg = cc.getContext('2d', { willReadFrequently: true }); cg.drawImage(ci, 0, 0, W, H); const cd = cg.getImageData(0, 0, W, H).data; E.mugRecorte = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) E.mugRecorte[i] = cd[i * 4 + 3]; }
      }
      E.recorte = null; E.fundos = null; E.cutOrig = null; E.modelo = null; E.arrastando = false; if (tool === 'ajuste') tool = 'pos';
      if (cut) {
        const fs = [];
        for (const f of (s.fundos && s.fundos.length ? s.fundos : [fundoPadrao(1)])) {
          const src = f.bgBlob ? urlOf('b' + key + f.id, f.bgBlob) : f.img ? `../assets/fundos/cena-${p2(s.id)}-${f.id}.webp${vq}` : null;
          fs.push({ ...f, _im: src ? await loadImg(src).catch(() => null) : null });
        }
        E.img = document.createElement('canvas'); E.img.width = W; E.img.height = H;   // a foto final é outra tela; o recorte fica intacto
        // original da modelo (para mover/redimensionar sem perder qualidade); sem ele, o próprio recorte serve de original
        const orig = s.draft && s.draft.cutOrigBlob ? await loadImg(urlOf('o' + key, s.draft.cutOrigBlob)).catch(() => null) : null;
        E.cutOrig = orig || c; E.cutOrigBlob = (s.draft && s.draft.cutOrigBlob) || null; E.modelo = orig && s.draft.modelo ? { ...s.draft.modelo } : { x: 0, y: 0, w: W }; E.cutMudou = false;
        if (!orig) { const cc = document.createElement('canvas'); cc.width = W; cc.height = H; cc.getContext('2d').drawImage(c, 0, 0); E.cutOrig = cc; }
        prepararRecorte(c, (s.draft && s.draft.cutBlob) || null, fs);
      }
      // máscara existente (rascunho salvo ou a do site)
      let mi = null;
      if (s.draft && s.draft.maskBlob) mi = await loadImg(urlOf('m' + key, s.draft.maskBlob)).catch(() => null);
      else if (!s.isNew && !(s.draft && s.draft.imageBlob)) mi = await loadImg(s.mask).catch(() => null);
      if (mi) { const M = Cor.maskPixels(mi, W, H, (q, im) => q.drawImage(im, 0, 0, W, H)); E.auto = M; E.origem = s.draft && s.draft.maskBlob ? 'rascunho' : 'site'; }
      for (const [k, v] of [['board', ''], ['empty', 'none']]) $(k).style.display = v;
      $('cv').width = W; $('cv').height = H; $('cv').style.width = W + 'px'; $('cv').style.height = H + 'px';
      $('ov').width = W + 2 * PAD; $('ov').height = H + 2 * PAD; $('ov').style.width = (W + 2 * PAD) + 'px'; $('ov').style.height = (H + 2 * PAD) + 'px'; $('ov').style.left = $('ov').style.top = -PAD + 'px';
      hist = []; hi = -1; compor(); push(); fit(); painel(); renderList(); render();
      busy(false);
      prepararIA();
    } catch (e) { busy(false); toast(e.message, true); }
  }
  /* o passo lento da IA (ler a foto) roda assim que o cenário abre; reabrir é instantâneo (fica guardado) */
  let iaFila = Promise.resolve();
  function prepararIA() {
    const key = E.key, ek = E.key + ':' + E.ver;
    E.samPronto = false; $('btnAuto').disabled = true; status('Preparando a IA para esta foto…');
    iaFila = iaFila.then(async () => {
      if (E.key !== key) return;
      const t0 = Date.now(), tick = setInterval(() => { if (E.key === key && !E.samPronto) status(`IA lendo a foto… ${Math.round((Date.now() - t0) / 1000)} s (só na 1ª vez)`); }, 1000);
      try {
        await Sam.init((p, m) => { if (E.key === key) status(m + ' ' + Math.round(p * 100) + '%'); });
        await Sam.setImage(E.recorte ? E.recorte.samSrc : E.img, ek);
        if (E.key === key) { E.samPronto = true; $('btnAuto').disabled = false; status(''); if (E.autoQuandoPronto) { E.autoQuandoPronto = false; auto(); } }
      } catch (e) { if (E.key === key) { status('Falha ao preparar a IA: ' + e.message); toast('IA indisponível: ' + e.message, true); } }
      finally { clearInterval(tick); }
    });
  }
  async function iaPronta() { if (E.samPronto) return true; busy(true, 'Aguardando a IA terminar de ler a foto…'); await iaFila; busy(false); return E.samPronto; }
  function status(t) { const r = $('report'); if (!t) { mostrarRelatorio(); return; } r.hidden = false; r.innerHTML = `<span class="spin" style="display:inline-block;width:12px;height:12px;border-width:2px;vertical-align:-2px"></span> ${t}`; }

  /* ================= imagem recortada (fundo transparente) + fundos ================= */
  /* O recorte (produto sem fundo) é a imagem de trabalho: a máscara nunca passa da borda dele.
     O cenário pode ter VÁRIOS fundos; no site o cliente escolhe qual usar. O 1º é o principal (miniatura). */
  /* padrão: SEM fundo (transparente). Fundo é opcional; cada um que você criar vira uma opção para o cliente. */
  const fundoPadrao = (n, sem = true) => ({ id: 'f' + n, nome: sem ? 'Sem fundo' : 'Fundo ' + n, transparente: sem, cor: '#d9d2cb', desfoque: 0, sombra: sem ? 0 : .5, img: false, escala: 1, px: 0, py: 0 });
  function prepararRecorte(cut, cutBlob, fundos) {
    const W = cut.width, H = cut.height, g = cut.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, W, H).data, A = new Uint8Array(W * H), bin = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) { A[i] = d[i * 4 + 3]; bin[i] = A[i] > 127 ? 1 : 0; }
    const sam = document.createElement('canvas'); sam.width = W; sam.height = H; const sg = sam.getContext('2d', { willReadFrequently: true });
    sg.fillStyle = '#7d7d7d'; sg.fillRect(0, 0, W, H); sg.drawImage(cut, 0, 0);
    E.recorte = { cut, cutBlob, A, bin, samSrc: sam, D: sg.getImageData(0, 0, W, H).data };
    E.fundos = fundos && fundos.length ? fundos : [fundoPadrao(1)]; E.fi = 0;
    compositar();
  }
  function compositar() {
    if (!E.recorte) return;
    const f = E.fundos[E.fi], W = E.recorte.cut.width, H = E.recorte.cut.height, g = E.img.getContext('2d', { willReadFrequently: true });
    Fundo.compor(g, W, H, E.arrastando ? assarRecorte(E.modelo) : E.recorte.cut, f._im || null, E.arrastando || E.luzOff ? { ...f, _semLuz: true } : f);
    E.D = g.getImageData(0, 0, W, H).data; corCache = null;
    if (E.key) render();
  }
  function painelFundo() {
    const on = !!E.recorte; $('cardFundo').hidden = !on; if (!on) return;
    const f = E.fundos[E.fi];
    $('fundosLista').innerHTML = E.fundos.map((x, i) => `<button type="button" class="ft${i === E.fi ? ' on' : ''}" data-i="${i}" title="${x.nome}" style="${x.transparente ? '' : x._im ? `background-image:url(${x._im.src})` : `background:${x.cor}`}"${x.transparente ? ' data-t="1"' : ''}>${i === 0 ? '<i>principal</i>' : ''}</button>`).join('') + '<button type="button" class="ft add" id="fundoAdd" title="Adicionar outro fundo">＋</button>';
    $('bgSem').checked = !!f.transparente; $('bgOpcoes').hidden = !!f.transparente; $('bgPos').hidden = !f._im || !!f.transparente;
    $('bgNome').value = f.nome; $('bgCor').value = f.cor || '#d9d2cb'; $('bgDesf').value = f.desfoque; $('bgDesfV').textContent = f.desfoque + ' px'; $('bgSombra').value = Math.round(f.sombra * 100); $('bgSombraV').textContent = Math.round(f.sombra * 100) + '%';
    $('bgTirar').disabled = !f._im; $('bgDel').disabled = E.fundos.length < 2; $('bgPrinc').disabled = E.fi === 0;
    painelLuz(); painelAjustes();
  }
  /* ----- ajustes da imagem de fundo (por fundo): zoom, iluminação, contraste, vibração, temperatura, tom, P&B ----- */
  const AJ = ['luz', 'contraste', 'vibracao', 'temp', 'tom'];
  const ajNome = { luz: 'ajLuz', contraste: 'ajContraste', vibracao: 'ajVibracao', temp: 'ajTemp', tom: 'ajTom' };
  const sinal = (v) => (v > 0 ? '+' : '') + v;
  // zoom = largura do fundo / largura que cobre o quadro (100% = cobre o quadro inteiro)
  function larguraCobre(f) { const im = f._im, iw = im.naturalWidth, ih = im.naturalHeight; return iw * Math.max(E.W / iw, E.H / ih) / (E.W / 1254); }
  function zoomAtual(f) { if (!f._im) return 1; return f.bw ? f.bw / larguraCobre(f) : Math.max(1, f.escala || 1); }
  function painelAjustes() {
    const f = fa(); $('ajBox').hidden = !f._im || !!f.transparente; if ($('ajBox').hidden) return;
    const a = f.aj || {};
    AJ.forEach((k) => { $(ajNome[k]).value = a[k] || 0; $(ajNome[k] + 'V').textContent = sinal(a[k] || 0); });
    $('ajPb').checked = !!a.pb; $('ajVibracao').disabled = !!a.pb;
    const z = Math.round(zoomAtual(f) * 100); $('ajZoom').value = Math.max(100, Math.min(300, z)); $('ajZoomV').textContent = z + '%';
  }
  const mudaAj = (campo, v) => { const f = fa(); f.aj = { ...(f.aj || {}), [campo]: v }; if (!f.aj[campo]) delete f.aj[campo]; if (!Fundo.temAjuste(f.aj)) delete f.aj; mudouFundo(); };
  AJ.forEach((k) => { $(ajNome[k]).oninput = (e) => mudaAj(k, +e.target.value); });
  $('ajPb').onchange = (e) => mudaAj('pb', e.target.checked);
  $('ajZerar').onclick = () => { delete fa().aj; mudouFundo(); };
  $('ajZoom').oninput = (e) => {
    const f = fa(); if (!f._im) return; const z = +e.target.value / 100;
    if (f.bw) {                                   // fundo posicionado na caixa: cresce a partir do centro atual
      const r = f._im.naturalHeight / f._im.naturalWidth, cx = f.bx + f.bw / 2, cy = f.by + f.bw * r / 2, nw = larguraCobre(f) * z;
      Object.assign(f, { bw: nw, bx: cx - nw / 2, by: cy - nw * r / 2 });
    } else f.escala = z;
    mudouFundo();
  };
  /* ----- luz do cenário (por fundo) ----- */
  const LUZ0 = { cor: 0, exp: 0, dir: 0, ang: 0, borda: 0 };
  const setaDe = (a) => ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][Math.round(((a % 360) + 360) % 360 / 45) % 8];
  function painelLuz() {
    const L = { ...LUZ0, ...(fa().luz || {}) };
    $('luzCor').value = Math.round(L.cor * 100); $('luzCorV').textContent = Math.round(L.cor * 100) + '%';
    $('luzExp').value = Math.round(L.exp * 100); $('luzExpV').textContent = (L.exp > 0 ? '+' : '') + Math.round(L.exp * 100);
    $('luzDir').value = Math.round(L.dir * 100); $('luzDirV').textContent = Math.round(L.dir * 100) + '%';
    $('luzAng').value = Math.round(L.ang); $('luzAngV').textContent = setaDe(L.ang + 180);   // seta = para onde a luz vai
    $('luzBorda').value = Math.round(L.borda * 100); $('luzBordaV').textContent = Math.round(L.borda * 100) + '%';
    $('luzComparar').disabled = !Fundo.temLuz(fa().luz);
  }
  const mudaLuz = (campo, v) => { const f = fa(); f.luz = { ...LUZ0, ...(f.luz || {}), [campo]: v }; if (!Fundo.temLuz(f.luz)) delete f.luz; mudouFundo(); };
  $('luzCor').oninput = (e) => mudaLuz('cor', e.target.value / 100);
  $('luzExp').oninput = (e) => mudaLuz('exp', e.target.value / 100);
  $('luzDir').oninput = (e) => mudaLuz('dir', e.target.value / 100);
  $('luzAng').oninput = (e) => mudaLuz('ang', +e.target.value);
  $('luzBorda').oninput = (e) => mudaLuz('borda', e.target.value / 100);
  $('luzZero').onclick = () => { delete fa().luz; mudouFundo(); };
  $('luzAuto').onclick = () => {
    const f = fa(); if (f.transparente) return;
    const L = Fundo.autoLuz(E.W, E.H, E.recorte.cut, f._im || null, f);
    if (!L) { toast('Não consegui ler este fundo (ele precisa aparecer ao redor da modelo).', true); return; }
    f.luz = L; mudouFundo(); toast('Luz igualada ✓ Refine nos controles se quiser.');
  };
  { const b = $('luzComparar'), on = (v) => { if (!E.recorte || E.luzOff === v) return; E.luzOff = v; compositar(); };
    b.addEventListener('pointerdown', () => on(true)); ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => on(false))); }
  const mudouFundo = () => { E.dirty = true; compositar(); painelFundo(); $('btnSalvar').disabled = false; };
  const fa = () => E.fundos[E.fi];
  $('fundosLista').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fundoAdd') { const n = 1 + Math.max(0, ...E.fundos.map((x) => +String(x.id).replace(/\D/g, '') || 0)); E.fundos.push(fundoPadrao(n, false)); E.fi = E.fundos.length - 1; mudouFundo(); return; }
    E.fi = +b.dataset.i; compositar(); painelFundo();
  };
  $('bgNome').oninput = (e) => { fa().nome = e.target.value; E.dirty = true; $('btnSalvar').disabled = false; };
  $('bgCor').oninput = (e) => { Object.assign(fa(), { cor: e.target.value, img: false, _im: null, bgBlob: null, transparente: false }); mudouFundo(); };
  $('bgSem').onchange = (e) => { const f = fa(); f.transparente = e.target.checked; if (f.transparente) { f.sombra = 0; if (/^Fundo \d+$/.test(f.nome)) f.nome = 'Sem fundo'; } else if (f.nome === 'Sem fundo') f.nome = 'Fundo ' + String(f.id).replace(/\D/g, ''); mudouFundo(); };
  $('bgDesf').oninput = (e) => { fa().desfoque = +e.target.value; mudouFundo(); };
  $('bgSombra').oninput = (e) => { fa().sombra = e.target.value / 100; mudouFundo(); };
  $('bgTirar').onclick = () => { Object.assign(fa(), { img: false, _im: null, bgBlob: null }); mudouFundo(); };
  $('bgDel').onclick = () => { if (E.fundos.length < 2) return; E.fundos.splice(E.fi, 1); E.fi = Math.max(0, E.fi - 1); mudouFundo(); };
  $('bgPrinc').onclick = () => { const [f] = E.fundos.splice(E.fi, 1); E.fundos.unshift(f); E.fi = 0; mudouFundo(); };
  async function usarFundo(blob) { const im = await loadImg(URL.createObjectURL(blob)); const f = fa(); Object.assign(f, { _im: im, bgBlob: blob, img: true, transparente: false, escala: 1, px: 0, py: 0 }); delete f.bx; delete f.by; delete f.bw; if (f.nome === 'Sem fundo') f.nome = 'Fundo ' + String(f.id).replace(/\D/g, ''); if (!f.sombra) f.sombra = .5; mudouFundo(); toast('Fundo aplicado ✓'); }
  $('bgFile').onchange = (e) => { const f = e.target.files[0]; if (f) usarFundo(f); e.target.value = ''; };
  $('bgGerar').onclick = async () => {
    const ideia = $('bgIdeia').value.trim(); if (!ideia) { toast('Descreva o fundo (ex.: parede de tijolos com plantas).', true); return; }
    $('bgGerar').disabled = true; $('bgStatus').textContent = 'Gerando o fundo… (10 a 40 s)';
    try {
      let desc = ideia; try { desc = (await IA.groq(`Translate to English and expand into a short photographic description (max 45 words) of an EMPTY background/setting for a product photo: "${ideia}". No people, no products, no text. Answer with the description only.`)).replace(/^(here('| i)s|sure)[^:\n]*:\s*/i, '').replace(/^["'“”\s]+|["'“”\s]+$/g, ''); } catch (e) { /* segue com o texto original */ }
      let erroImg = null;
      const [b] = await IA.gerar(`${desc}. Empty scene, no people, no products, no text, eye-level camera, soft natural light, realistic depth of field, photorealistic background plate for product photography, square 1:1.`, 1, (i, bb, e) => { erroImg = e; });
      if (!b) throw new Error('A IA de imagem não respondeu' + (erroImg ? ` (${erroImg.message})` : '') + '. Tente de novo em instantes.');
      if (!fa().nome || /^Fundo \d+$/.test(fa().nome)) fa().nome = ideia.slice(0, 40);
      await usarFundo(b); $('bgStatus').textContent = '';
    } catch (e) { $('bgStatus').textContent = '❌ ' + e.message; }
    $('bgGerar').disabled = false;
  };
  /* ================= caixa de ajuste: mover e redimensionar a MODELO (recorte) e o FUNDO ================= */
  /* Modelo: a imagem original enviada é posicionada no quadro por {x, y, w} (altura proporcional). Ao soltar, o
     recorte é refeito nessa posição e a máscara, a área da estampa e os pontos acompanham (sem refazer a máscara).
     Fundo: cada fundo com imagem guarda {bx, by, bw}; pode passar das bordas do quadro (só o que está dentro aparece). */
  const PAD = 700;
  let alvoAjuste = 'modelo';
  function retModelo() { const T = E.modelo, o = E.cutOrig; return { x: T.x, y: T.y, w: T.w, h: T.w * (o.naturalHeight || o.height) / (o.naturalWidth || o.width) }; }
  function retFundo() {
    const f = fa(); if (!f || f.transparente || !f._im) return null;
    const iw = f._im.naturalWidth, ih = f._im.naturalHeight; if (f.bw) return { x: f.bx, y: f.by, w: f.bw, h: f.bw * ih / iw };
    const s = Math.max(E.W / iw, E.H / ih) * Math.max(1, f.escala || 1), w = iw * s, h = ih * s;   // formato antigo (escala/posição)
    return { x: (E.W - w) / 2 + (f.px || 0) * (w - E.W) / 2, y: (E.H - h) / 2 + (f.py || 0) * (h - E.H) / 2, w, h };
  }
  const retAlvo = () => (alvoAjuste === 'modelo' ? retModelo() : retFundo());
  function alca(r, x, y) {                                     // qual alça está sob o cursor (cantos e meio dos lados)
    const t = 16 / Z.z, P = [[0, 0], [1, 0], [0, 1], [1, 1]];
    for (const [i, j] of P) if (Math.abs(x - (r.x + r.w * i)) < t && Math.abs(y - (r.y + r.h * j)) < t) return [i, j];
    return x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h ? 'mover' : null;
  }
  function cursorAjuste(x, y) { const r = retAlvo(); if (!r) return 'not-allowed'; const a = alca(r, x, y); return !a ? 'default' : a === 'mover' ? 'move' : (a[0] === a[1] ? 'nwse-resize' : 'nesw-resize'); }
  function iniciaAjuste(x, y) {
    let r = retAlvo(), a = r && alca(r, x, y);
    if (!a && alvoAjuste === 'fundo') { const rm = retModelo(), am = alca(rm, x, y); if (am) { alvoAjuste = 'modelo'; marcaAlvo(); r = rm; a = am; } }
    if (!a) return;
    drag = { t: 'ajuste', a, r0: { ...r }, x0: x, y0: y, T0: { ...E.modelo } };
  }
  function moveAjuste(x, y) {
    const { a, r0, x0, y0 } = drag; let r;
    if (a === 'mover') r = { ...r0, x: r0.x + x - x0, y: r0.y + y - y0 };
    else {                                                     // redimensiona mantendo a proporção, ancorado no canto oposto
      const ax = r0.x + r0.w * (1 - a[0]), ay = r0.y + r0.h * (1 - a[1]), sx = Math.abs(x - ax) / r0.w, sy = Math.abs(y - ay) / r0.h, s = Math.max(.05, Math.max(sx, sy));
      const w = r0.w * s, h = r0.h * s; r = { x: a[0] ? ax : ax - w, y: a[1] ? ay : ay - h, w, h };
    }
    if (alvoAjuste === 'modelo') { E.modelo = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w) }; E.arrastando = true; compositar(); }
    else { Object.assign(fa(), { bx: Math.round(r.x), by: Math.round(r.y), bw: Math.round(r.w) }); compositar(); }
    overlay();
  }
  function fimAjuste() {
    if (alvoAjuste === 'fundo') { E.dirty = true; $('btnSalvar').disabled = false; painelFundo(); return; }
    E.arrastando = false; aplicarModelo(drag.T0, E.modelo);
  }
  /* refaz o recorte na nova posição e leva junto máscara, área da estampa e pontos */
  function aplicarModelo(T0, T1) {
    if (T0.x === T1.x && T0.y === T1.y && T0.w === T1.w) { compositar(); return; }
    const W = E.W, H = E.H, a = T1.w / T0.w, bx = T1.x - a * T0.x, by = T1.y - a * T0.y;
    const mc = document.createElement('canvas'); mc.width = W; mc.height = H; const mg = mc.getContext('2d', { willReadFrequently: true }), id = mg.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const j = i * 4; id.data[j] = id.data[j + 1] = id.data[j + 2] = 255; id.data[j + 3] = E.alpha[i]; }
    mg.putImageData(id, 0, 0);
    const nc = document.createElement('canvas'); nc.width = W; nc.height = H; const ng = nc.getContext('2d', { willReadFrequently: true }); ng.imageSmoothingQuality = 'high';
    ng.setTransform(a, 0, 0, a, bx, by); ng.drawImage(mc, 0, 0); const nd = ng.getImageData(0, 0, W, H).data, A = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) A[i] = nd[i * 4 + 3];
    const mp = (p) => [Math.round(p[0] * a + bx), Math.round(p[1] * a + by), ...p.slice(2)];
    const fi = E.fi, fundos = E.fundos;
    prepararRecorte(assarRecorte(T1), null, fundos); E.fi = fi;
    Object.assign(E, { auto: A, sam: Uint8Array.from(A, (v) => v > 127 ? 1 : 0), fab: null, addL: new Uint8Array(W * H), delL: new Uint8Array(W * H),
      autoPts: E.autoPts.map(mp), manPts: E.manPts.map(mp), sugs: E.sugs.map((q) => ({ ...q, x: Math.round(q.x * a + bx), y: Math.round(q.y * a + by) })),
      zona: E.zona && [(E.zona[0] * W * a + bx) / W, (E.zona[1] * H * a + by) / H, E.zona[2] * a, E.zona[3] * a].map((v) => Math.round(v * 1e4) / 1e4),
      ver: 'm' + Date.now(), cutMudou: true, dirty: true });
    // partes da modelo que antes estavam fora do quadro não tinham máscara: refaz a máscara na nova posição
    // (os pontos manuais acompanham); até lá fica a máscara antiga reposicionada
    E.autoQuandoPronto = true;
    compositar(); compor(); push(); painel(); render(); prepararIA();
    toast('Modelo ajustada. A máscara será refeita para a nova posição em instantes…');
  }
  /* desenha a imagem original da modelo na posição T, num quadro do tamanho do cenário */
  function assarRecorte(T) {
    const c = document.createElement('canvas'); c.width = E.W; c.height = E.H; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    const o = E.cutOrig; g.drawImage(o, T.x, T.y, T.w, T.w * (o.naturalHeight || o.height) / (o.naturalWidth || o.width)); return c;
  }
  function caixaAjuste(x, k) {
    const W = E.W, H = E.H, r = retAlvo();
    // o que passa do quadro aparece esmaecido (fundo e modelo), para você ver o que fica de fora
    x.save(); x.beginPath(); x.rect(-PAD, -PAD, W + 2 * PAD, H + 2 * PAD); x.rect(0, 0, W, H); x.clip('evenodd'); x.globalAlpha = .35;
    const f = fa(), rf = retFundo(); if (rf) x.drawImage(f._im, rf.x, rf.y, rf.w, rf.h);
    const rm = retModelo(); x.drawImage(E.cutOrig, rm.x, rm.y, rm.w, rm.h); x.restore();
    x.save(); x.strokeStyle = '#fff'; x.lineWidth = 3 * k; x.strokeRect(0, 0, W, H); x.restore();
    if (!r) { x.fillStyle = '#2a173acc'; x.font = `600 ${18 * k}px sans-serif`; x.fillText('Este fundo não tem imagem para ajustar.', 20 * k, 40 * k); return; }
    x.save(); x.lineWidth = 2 * k; x.setLineDash([8 * k, 6 * k]); x.strokeStyle = '#fff'; x.strokeRect(r.x, r.y, r.w, r.h); x.lineDashOffset = 7 * k; x.strokeStyle = alvoAjuste === 'modelo' ? '#d83b87' : '#1f7ae0'; x.strokeRect(r.x, r.y, r.w, r.h); x.setLineDash([]);
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { x.fillStyle = '#fff'; x.strokeStyle = alvoAjuste === 'modelo' ? '#d83b87' : '#1f7ae0'; x.lineWidth = 2.5 * k; x.beginPath(); x.rect(r.x + r.w * i - 8 * k, r.y + r.h * j - 8 * k, 16 * k, 16 * k); x.fill(); x.stroke(); }
    x.fillStyle = alvoAjuste === 'modelo' ? '#d83b87' : '#1f7ae0'; x.font = `700 ${15 * k}px sans-serif`; x.fillText(alvoAjuste === 'modelo' ? 'MODELO' : 'FUNDO', r.x + 6 * k, r.y - 8 * k);
    x.restore();
  }
  function marcaAlvo() { document.querySelectorAll('[data-alvo]').forEach((b) => b.classList.toggle('on', b.dataset.alvo === alvoAjuste)); overlay(); }
  document.querySelectorAll('[data-alvo]').forEach((b) => { b.onclick = () => { alvoAjuste = b.dataset.alvo; if (alvoAjuste === 'fundo' && !retFundo()) { toast('Escolha um fundo com imagem para ajustar.', true); alvoAjuste = 'modelo'; } setTool('ajuste'); marcaAlvo(); }; });
  $('bgCentro').onclick = () => { const f = fa(); delete f.bx; delete f.by; delete f.bw; Object.assign(f, { escala: 1, px: 0, py: 0 }); mudouFundo(); };
  $('modeloCentro').onclick = () => { if (!E.cutOrig) return; const T0 = { ...E.modelo }; E.modelo = encaixe(E.cutOrig); aplicarModelo(T0, E.modelo); };
  /* encaixe padrão da modelo: inteira, centralizada, apoiada embaixo */
  function encaixe(o) { const iw = o.naturalWidth || o.width, ih = o.naturalHeight || o.height, S = E.W, k = Math.min(S * .94 / iw, S * .94 / ih), w = iw * k, h = ih * k; return { x: Math.round((S - w) / 2), y: Math.round(S - h - S * .03), w: Math.round(w) }; }

  /* foto final com um fundo específico (para a imagem principal/miniatura do site) */
  function fotoCom(f) { const c = document.createElement('canvas'); c.width = E.W; c.height = E.H; Fundo.compor(c.getContext('2d'), E.W, E.H, E.recorte.cut, f._im || null, f); return c; }

  /* ================= máscara: composição, IA, histórico ================= */
  function compor() {
    const N = E.W * E.H, A = E.alpha, a = E.auto, ad = E.addL, de = E.delL;
    const ct = E.recorte ? E.recorte.A : null;
    for (let i = 0; i < N; i++) { let v = a ? a[i] : 0; const d = 255 - de[i]; if (d < v) v = d; if (ad[i] > v) v = ad[i]; if (ct && ct[i] < v) v = ct[i]; A[i] = v; }
    E.review = null;
  }
  const nCanecas = () => (E.mugs && E.mugs.length) || E.sc.qtd || 1;
  const opts = () => ({ alcance: +$('alcance').value, suavidade: +$('suav').value, produtos: E.sc.tipo === 'dupla' ? 2 : E.sc.kind === 'c' ? nCanecas() : 1 });
  function hint() {
    if (E.sc.kind === 'c') {
      if (E.mugs && E.mugs.length) return { mugs: E.mugs };
      const pos = E.manPts.filter((p) => p[2] === 1);
      return { ...(E.alphaNova ? { alpha: E.alphaNova } : {}), ...(pos.length ? { pontos: pos } : {}), produtos: nCanecas() };
    }
    const al = E.recorte ? { alpha: E.recorte.bin } : {};
    if (E.zona) return { ...al, zona: E.zona, tipo: E.sc.tipo, produtos: E.sc.tipo === 'dupla' ? 2 : 1 };
    const pos = E.manPts.filter((p) => p[2] === 1); if (pos.length) return { ...al, pontos: pos };
    return E.recorte ? al : null;
  }
  /* pixels que a IA analisa: na imagem recortada, o recorte sobre cinza neutro (o fundo escolhido não interfere) */
  const Dm = () => (E.recorte ? E.recorte.D : E.D);
  function fabDe() {                                          // mapa de tecido sem rodar o automático
    if (E.fab) return E.fab;
    const ref = new Uint8Array(E.W * E.H);
    if (E.alpha.some((v) => v > 200)) { const core = O.erode(Uint8Array.from(E.alpha, (v) => v > 200 ? 1 : 0), E.W, E.H, 6); for (let i = 0; i < ref.length; i++) ref[i] = core[i]; }
    for (const [x, y, l] of E.manPts) if (l === 1) for (let yy = Math.max(0, y - 14); yy < Math.min(E.H, y + 14); yy++) for (let xx = Math.max(0, x - 14); xx < Math.min(E.W, x + 14); xx++) ref[yy * E.W + (xx | 0)] = 1;
    E.fab = O.fabric(Dm(), E.W, E.H, ref); return E.fab;
  }
  async function auto() {
    if (!E.key) return;
    if (!E.samPronto) { E.autoQuandoPronto = true; toast('A IA ainda está lendo a foto; a máscara começa assim que terminar.'); await iaFila; return; }
    busy(true, 'Reconhecendo o produto…');
    try {
      const r = await AutoMask.run(E.img, Dm(), E.W, E.H, hint(), { ...opts(), manual: E.manPts }, (m) => busy(true, m));
      Object.assign(E, { autoPts: r.points, sam: r.sam, fab: r.fab, auto: r.alpha, sugs: r.sugestoes, origem: 'ia', dirty: true });
      if (!E.zona && E.sc.kind === 'g') E.zona = zonaAuto(r.bin);
      compor();
      if (E.sc.kind === 'c' && !(E.mugs && E.mugs.length)) {   // cenário novo de caneca: a IA calcula a área da arte pela máscara
        const g = MugFit.calcular(E.alpha, E.W, E.H, E.sc.qtd || 0);
        if (g.length) { E.mugs = g; E.mugSel = 0; E.mugsMudou = true; tool = 'pos'; setTool('zona'); }
      }
      push(); painel(); render();
      toast(E.sugs.length ? `Máscara pronta. A IA deixou ${E.sugs.length} sugestão(ões) para você conferir.` : 'Máscara pronta ✓');
    } catch (e) { toast(e.message, true); }
    busy(false);
  }
  let rerunT = 0;
  async function refazerPontos() {
    if (!(await iaPronta())) return;
    const pts = E.autoPts.concat(E.manPts);
    if (!pts.some((p) => p[2] === 1)) { E.sam = null; E.auto = null; compor(); render(); painel(); return; }
    const my = ++rerunT; status('Atualizando a máscara…');
    try {
      const fab = fabDe() || (E.fab = O.fabric(Dm(), E.W, E.H, (() => { const r = new Uint8Array(E.W * E.H); for (const [x, y, l] of pts) if (l === 1) r[(y | 0) * E.W + (x | 0)] = 1; return O.dilate(r, E.W, E.H, 14); })()));
      const r = await AutoMask.rerun(Dm(), E.W, E.H, pts, fab, opts(), hint());
      if (my !== rerunT) return;
      Object.assign(E, { sam: r.sam, auto: r.alpha, origem: 'ia', dirty: true }); compor(); push(); painel(); render();
    } catch (e) { toast(e.message, true); }
    status('');
  }
  function refinar() { if (!E.sam) return; const r = O.finish(E.sam, Dm(), E.W, E.H, fabDe(), opts()); E.auto = r.alpha; E.dirty = true; compor(); push(); render(); painel(); }

  /* histórico: guarda só referências; camadas do pincel são copiadas no começo de cada pincelada */
  function push() {
    hist = hist.slice(0, hi + 1);
    hist.push({ man: E.manPts.slice(), autoPts: E.autoPts, sam: E.sam, auto: E.auto, add: E.addL, del: E.delL, zona: E.zona && E.zona.slice(), sugs: E.sugs });
    if (hist.length > 14) hist.shift(); hi = hist.length - 1; botoesHist();
  }
  function restaurar() { const h = hist[hi]; Object.assign(E, { manPts: h.man.slice(), autoPts: h.autoPts, sam: h.sam, auto: h.auto, addL: h.add, delL: h.del, zona: h.zona && h.zona.slice(), sugs: h.sugs, dirty: true }); compor(); botoesHist(); painel(); render(); }
  const undo = () => { if (hi > 0) { hi--; restaurar(); } }, redo = () => { if (hi < hist.length - 1) { hi++; restaurar(); } };
  function botoesHist() { $('undo').disabled = hi < 1; $('redo').disabled = hi >= hist.length - 1; }
  $('undo').onclick = undo; $('redo').onclick = redo;

  /* área de impressão automática: maior retângulo central coberto pelo produto */
  function zonaAuto(M) {
    const W = E.W, H = E.H; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (M[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) return null;
    const ii = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += M[y * W + x] ? 1 : 0; ii[(y + 1) * (W + 1) + x + 1] = ii[y * (W + 1) + x + 1] + s; } }
    const cov = (a, b, c, d) => (ii[d * (W + 1) + c] - ii[b * (W + 1) + c] - ii[d * (W + 1) + a] + ii[b * (W + 1) + a]) / Math.max(1, (c - a) * (d - b));
    const bw = x1 - x0, bh = y1 - y0, eco = E.sc.tipo === 'ecobag';
    let a = Math.round(x0 + bw * (eco ? .14 : .24)), c = Math.round(x1 - bw * (eco ? .14 : .24)), b = Math.round(y0 + bh * (eco ? .38 : .2)), d = Math.round(y1 - bh * (eco ? .1 : .28));
    for (let k = 0; k < 400 && cov(a, b, c, d) < .985; k++) {
      const s = { l: cov(a, b, a + 8, d), r: cov(c - 8, b, c, d), t: cov(a, b, c, b + 8), b: cov(a, d - 8, c, d) }, m = Object.keys(s).reduce((p, q) => s[p] < s[q] ? p : q);
      if (m === 'l') a += 4; else if (m === 'r') c -= 4; else if (m === 't') b += 4; else d -= 4;
      if (c - a < W * .1 || d - b < H * .1) break;
    }
    return [a / W, b / H, (c - a) / W, (d - b) / H].map((v) => Math.round(v * 1e4) / 1e4);
  }
  /* calibração de luz do cenário (igual a tools/gerar_mapas.py): ref, dobra, escuro */
  function calibrar() {
    if (!E.zona) return {};
    const W = E.W, H = E.H, [zx, zy, zw, zh] = E.zona, x0 = Math.round(zx * W), y0 = Math.round(zy * H), x1 = Math.round((zx + zw) * W), y1 = Math.round((zy + zh) * H), w = x1 - x0, h = y1 - y0;
    const L = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = ((y0 + y) * W + x0 + x) * 4; L[y * w + x] = .299 * E.D[j] + .587 * E.D[j + 1] + .114 * E.D[j + 2]; }
    let low = L; for (let k = 0; k < 3; k++) low = O.box(low, w, h, 18);
    const v = Array.from(low).sort((a, b) => a - b), ref = v[Math.floor(v.length * .75)];
    let s = 0, s2 = 0; for (let i = 0; i < L.length; i++) { const q = (L[i] - low[i]) / Math.max(low[i], 40); s += q; s2 += q * q; }
    const hf = Math.sqrt(Math.max(0, s2 / L.length - (s / L.length) ** 2));
    return { ref: Math.round(ref * 10) / 10, dobra: Math.round(Math.min(90, Math.max(45, 45 + hf * 600))), escuro: ref < 110 };
  }

  /* ================= desenho ================= */
  let raf = 0, corT = 0, corCache = null;
  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(desenhar); };
  function desenhar() {
    if (!E.key) return;
    const W = E.W, H = E.H, g = $('cv').getContext('2d', { willReadFrequently: true }), D = E.D, A = E.alpha;
    if (E.arrastando || tool === 'ajuste') { g.clearRect(0, 0, W, H); g.drawImage(E.img, 0, 0); overlay(); return; }
    if (E.sc.kind === 'c' && tool === 'zona' && E.camada !== 'recorte') { g.clearRect(0, 0, W, H); g.drawImage(E.img, 0, 0); arteCanecas(g); overlay(); return; }
    if (E.camada === 'recorte') {                              // o que fica: normal + contorno verde; o resto escurecido
      const id = g.createImageData(W, H), o = id.data, R = E.rc.A;
      for (let i = 0; i < W * H; i++) {
        const j = i * 4, a = R[i] / 255; o[j] = D[j] * a + (D[j] * .28 + 20) * (1 - a); o[j + 1] = D[j + 1] * a + (D[j + 1] * .28 + 20) * (1 - a); o[j + 2] = D[j + 2] * a + (D[j + 2] * .28 + 30) * (1 - a); o[j + 3] = 255;
        const x = i % W; if (x > 0 && x < W - 1 && i > W && i < W * H - W) { const c = R[i] > 127; if ((R[i - 1] > 127) !== c || (R[i + 1] > 127) !== c || (R[i - W] > 127) !== c || (R[i + W] > 127) !== c) { o[j] = 40; o[j + 1] = 220; o[j + 2] = 120; } }
      }
      g.putImageData(id, 0, 0); overlay(); return;
    }
    if (view === 'cor') {
      if (!corCache || corCache.cor !== cor || corCache.A !== E.alphaVer) {
        clearTimeout(corT);
        g.clearRect(0, 0, W, H); g.drawImage(E.img, 0, 0);
        corT = setTimeout(() => { const id = new ImageData(new Uint8ClampedArray(D), W, H); Cor.recolor(id.data, A, W * H, cor, { ...(E.sc.kind === 'c' ? OPT_C : OPT_G), W }); corCache = { cor, A: E.alphaVer, id }; if (view === 'cor') { g.putImageData(id, 0, 0); overlay(); } }, 30);
      } else g.putImageData(corCache.id, 0, 0);
      overlay(); return;
    }
    const id = g.createImageData(W, H), o = id.data; g.clearRect(0, 0, W, H);
    if (view === 'orig') g.drawImage(E.img, 0, 0);
    else if (view === 'mask') { for (let i = 0; i < W * H; i++) { const j = i * 4; o[j] = o[j + 1] = o[j + 2] = A[i]; o[j + 3] = 255; } g.putImageData(id, 0, 0); }
    else if (view === 'duv') {
      if (!E.review) E.review = O.review(Uint8Array.from(A, (v) => v > 127 ? 1 : 0), fabDe(), W, H);
      const dv = E.review.doubt;
      for (let i = 0; i < W * H; i++) {
        const j = i * 4, a = A[i] / 255; let r = D[j] * .55, gg = D[j + 1] * .55, b = D[j + 2] * .55;
        r += a * 40; b += a * 70;
        if (dv[i] === 1) { r = 255; gg = 196; b = 0; } else if (dv[i] === 2) { r = 235; gg = 40; b = 60; }
        o[j] = r; o[j + 1] = gg; o[j + 2] = b; o[j + 3] = Math.max(D[j + 3], dv[i] ? 255 : 0);
      }
      g.putImageData(id, 0, 0);
    } else {                                                   // máscara sobre a foto: magenta translúcido + contorno
      for (let i = 0; i < W * H; i++) {
        const j = i * 4, a = A[i] / 255 * .5; o[j] = D[j] * (1 - a) + 236 * a; o[j + 1] = D[j + 1] * (1 - a) + 30 * a; o[j + 2] = D[j + 2] * (1 - a) + 160 * a; o[j + 3] = Math.max(D[j + 3], A[i]);
        const x = i % W; if (x > 0 && x < W - 1 && i > W && i < W * H - W) { const c = A[i] > 127, n = (A[i - 1] > 127) !== c || (A[i + 1] > 127) !== c || (A[i - W] > 127) !== c || (A[i + W] > 127) !== c; if (n) { o[j] = 255; o[j + 1] = 40; o[j + 2] = 150; } }
      }
      g.putImageData(id, 0, 0);
    }
    overlay();
  }
  let cursor = null, zDrag = null;
  /* cursor do pincel em coordenadas de tela: nítido em qualquer zoom; de 1 a 2 mostra exatamente os pixels pintados */
  function cursorPincel() {
    const el = $('bcur'), on = !!(E.key && cursor && (tool === 'add' || tool === 'del') && !espaco); el.hidden = !on; if (!on) return;
    const r = +$('brush').value, z = Z.z; let cx = cursor[0], cy = cursor[1];
    const rr = r < 3 ? Math.max(.5, r - .5) : r; if (r === 1) { cx = Math.floor(cx) + .5; cy = Math.floor(cy) + .5; }
    const d = Math.max(4, 2 * rr * z); Object.assign(el.style, { width: d + 'px', height: d + 'px', left: (Z.tx + cx * z - d / 2) + 'px', top: (Z.ty + cy * z - d / 2) + 'px', borderRadius: r === 1 ? '0' : '50%', borderColor: tool === 'add' ? '#1f9d55' : '#d6334f' });
  }
  function overlay() {
    cursorPincel();
    if (!E.key) return;
    const x = $('ov').getContext('2d'), W = E.W, H = E.H, k = 1 / Z.z; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W + 2 * PAD, H + 2 * PAD); x.setTransform(1, 0, 0, 1, PAD, PAD);
    if (tool === 'ajuste' && E.recorte) { caixaAjuste(x, k); return; }
    if (E.camada === 'recorte') {
      if (E.rc.box) { const b = E.rc.box; x.save(); x.setLineDash([8 * k, 6 * k]); x.lineWidth = 2 * k; x.strokeStyle = '#28dc78aa'; x.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); x.restore(); }
      for (const p of E.rc.autoPts) { x.beginPath(); x.arc(p[0], p[1], 4 * k, 0, 7); x.fillStyle = '#ffffffcc'; x.fill(); }
      for (const [px, py, l] of E.rc.pts) { x.beginPath(); x.arc(px, py, 10 * k, 0, 7); x.fillStyle = l ? '#1f9d55' : '#d6334f'; x.fill(); x.lineWidth = 2.5 * k; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.font = `bold ${15 * k}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(l ? '+' : '−', px, py + .5 * k); }
      return;
    }
    if (E.sc.kind === 'c' && tool === 'zona') { desenhaCanecas(x, k); return; }
    if (E.zona && (E.sc.kind === 'g') && (tool === 'zona' || view !== 'orig')) {
      const [a, b, c, d] = zDrag || E.zona; x.save(); x.lineWidth = 2.5 * k; x.setLineDash([10 * k, 7 * k]); x.strokeStyle = '#fff'; x.strokeRect(a * W, b * H, c * W, d * H); x.lineDashOffset = 8 * k; x.strokeStyle = '#873fa0'; x.strokeRect(a * W, b * H, c * W, d * H); x.restore();
    }
    if (view !== 'orig' && view !== 'cor') for (const p of E.autoPts) { x.beginPath(); x.arc(p[0], p[1], 4 * k, 0, 7); x.fillStyle = p[2] ? '#ffffffcc' : '#00000088'; x.fill(); }
    for (const [px, py, l] of E.manPts) {
      x.beginPath(); x.arc(px, py, 10 * k, 0, 7); x.fillStyle = l ? '#1f9d55' : '#d6334f'; x.fill(); x.lineWidth = 2.5 * k; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = '#fff'; x.font = `bold ${15 * k}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(l ? '+' : '−', px, py + .5 * k);
    }
    if (view === 'duv' || view === 'over') E.sugs.forEach((s, i) => { x.beginPath(); x.arc(s.x, s.y, 14 * k, 0, 7); x.fillStyle = '#e6a700'; x.fill(); x.lineWidth = 2.5 * k; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.font = `bold ${14 * k}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i + 1, s.x, s.y + .5 * k); });
  }

  /* ================= canecas: área da arte (geometria de cada caneca) =================
     Mesmo modelo do site (js/mugs.js): cilindro com centro cx, raio R, topo yTopC (curva ryT), base yBotC (curva ryB),
     girado em 'rot' graus em volta de (cx, meio). A prévia enrola a arte de exemplo igual ao site. */
  const MFW = 1061, MFH = 480, M_GAP = 32 * Math.PI / 180, M_M0 = 0, M_M1 = 0;   // igual ao site (margem 0)
  let arteFrame = null;
  (async () => {
    try {
      const im = await loadImg('../' + CANECAS_ARTE), c = document.createElement('canvas'); c.width = MFW; c.height = MFH;
      const g = c.getContext('2d', { willReadFrequently: true }), ia = im.width / im.height, fa = MFW / MFH; let dw, dh;
      if (ia > fa) { dh = MFH; dw = dh * ia; } else { dw = MFW; dh = dw / ia; }
      g.imageSmoothingQuality = 'high'; g.drawImage(im, (MFW - dw) / 2, (MFH - dh) / 2, dw, dh); arteFrame = g.getImageData(0, 0, MFW, MFH).data;
      if (E.key && E.sc.kind === 'c' && tool === 'zona') render();
    } catch (e) { /* sem arte de exemplo: só os contornos */ }
  })();
  const mugPiv = (m) => [m.cx, (m.yTopC + m.yBotC) / 2];
  const hndOf = (m) => (m.handle === 0 ? 0 : m.handle || (m.half === 0 ? -1 : 1));
  /* cenas com 3 canecas: cada uma mostra um terço da arte (esquerda, meio, direita), pela posição na foto */
  function partes() {
    if (!E.mugs) return;
    const n = E.mugs.length, ord = E.mugs.map((m, i) => [m.cx, i]).sort((a, b) => a[0] - b[0]);
    ord.forEach(([, i], k) => { const m = E.mugs[i]; if (n === 3) { m.parts = 3; m.part = k; } else { delete m.parts; delete m.part; } });
  }
  function mugImg(m, xu, yu) { const f = (m.rot || 0) * Math.PI / 180, c = Math.cos(f), sn = Math.sin(f), [px, py] = mugPiv(m), dx = xu - px, dy = yu - py; return [px + dx * c - dy * sn, py + dx * sn + dy * c]; }
  function mugUp(m, x, y) { const f = (m.rot || 0) * Math.PI / 180, c = Math.cos(f), sn = Math.sin(f), [px, py] = mugPiv(m), dx = x - px, dy = y - py; return [px + dx * c + dy * sn, py - dx * sn + dy * c]; }
  function arteCanecas(g) {
    if (!arteFrame || !E.mugs) return;
    const W = E.W, H = E.H, span = Math.PI - M_GAP, vs = 1 - M_M0 - M_M1;
    partes();
    for (const m of E.mugs) {
      const hnd = hndOf(m), os = -hnd, np = m.parts || 2, hw = MFW / np, off = (m.part != null ? m.part : m.half != null ? m.half : hnd > 0 ? 1 : 0) * hw;
      const kAsp = MFH / ((1 - M_M0 - M_M1) * Math.max(1, m.yBotC - m.yTopC)) * m.R;
      let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
      for (const [ux, uy] of [[m.cx - m.R - 8, m.yTopC - m.ryT - 8], [m.cx + m.R + 8, m.yTopC - m.ryT - 8], [m.cx - m.R - 8, m.yBotC + 8], [m.cx + m.R + 8, m.yBotC + 8]]) { const [ix, iy] = mugImg(m, ux, uy); bx0 = Math.min(bx0, ix); bx1 = Math.max(bx1, ix); by0 = Math.min(by0, iy); by1 = Math.max(by1, iy); }
      const x0 = Math.max(0, Math.floor(bx0)), x1 = Math.min(W - 1, Math.ceil(bx1)), y0 = Math.max(0, Math.floor(by0)), y1 = Math.min(H - 1, Math.ceil(by1)), w = x1 - x0 + 1, h = y1 - y0 + 1;
      if (w < 2 || h < 2) continue;
      const id = new ImageData(w, h), o = id.data, A = E.alpha;
      if (m.env) { previaCurvas(m, g, hnd, np, hw, off, kAsp); continue; }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (A && A[y * W + x] < 8) continue;                    // a arte só aparece sobre o produto (como no site)
        const [xu, yu] = mugUp(m, x + .5, y + .5); let s = (xu - m.cx) / m.R, uu;
        if (np >= 3) {                                         // 3 canecas: frente inteira com arte, na proporção certa (igual ao site)
          if (Math.abs(s) >= 1) { if ((Math.abs(s) - 1) * m.R > 3.5) continue; s = Math.sign(s) * .9995; }
          const th = Math.asin(s); if (hnd && th * hnd > Math.PI / 2 - M_GAP) continue;
          const t0 = hnd < 0 ? -(Math.PI / 2 - M_GAP) : -Math.PI / 2, t1 = hnd > 0 ? Math.PI / 2 - M_GAP : Math.PI / 2, tk = kAsp * Math.min(1, (MFW - 1) / (kAsp * (t1 - t0)));
          const c0 = Math.min(MFW - 1 - tk * t1, Math.max(-tk * t0, (m.part + .5) * hw)), ax = c0 + th * tk; if (ax < 0 || ax > MFW - 1) continue;
          uu = (ax - off) / hw;
        } else if (hnd === 0) { if (Math.abs(s) >= 1) { if ((Math.abs(s) - 1) * m.R > 3.5) continue; s = Math.sign(s) * .9995; } uu = (Math.asin(s) + Math.PI / 2) / Math.PI; }
        else {
          const so = s * os; if (so >= 1) { if ((so - 1) * m.R > 3.5) continue; s = os * .9995; } else if (so <= -1) continue;
          const th = Math.asin(s), d = os > 0 ? Math.PI / 2 - th : th + Math.PI / 2; if (d > span) continue;
          const t = d / span; uu = hnd < 0 ? 1 - t : t;
        }
        const k = Math.sqrt(1 - s * s), yT = m.yTopC - m.ryT * (1 - k), yB = m.yBotC - m.ryB * (1 - k), v = (yu - yT) / (yB - yT);
        if (v < M_M0 || v > 1 - M_M1) continue;
        const fx = Math.min(MFW - 1, Math.max(0, (off + uu * hw) | 0)), fy = Math.min(MFH - 1, Math.max(0, ((v - M_M0) / vs * MFH) | 0)), j = (fy * MFW + fx) * 4, q = ((y - y0) * w + (x - x0)) * 4;
        o[q] = arteFrame[j]; o[q + 1] = arteFrame[j + 1]; o[q + 2] = arteFrame[j + 2]; o[q + 3] = arteFrame[j + 3] * .96 * (A ? A[y * W + x] / 255 : 1);
      }
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(id, 0, 0);
      g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(c, x0, y0); g.restore();
    }
  }
  /* prévia no modo Curvas: mesmo mapa do site (js/envelope.js) */
  function previaCurvas(m, g, hnd, np, hw, off, kAsp) {
    const W = E.W, H = E.H, A = E.alpha, span = Math.PI - M_GAP, [t0, t1] = Envelope.arco(hnd, M_GAP), ext = { l: hnd >= 0 ? 4 : 0, r: hnd <= 0 ? 4 : 0 };
    const M = Envelope.map(m.env, t0, t1, 1, W, H, ext), id = new ImageData(M.w, M.h), o = id.data;
    const tk = kAsp * Math.min(1, (MFW - 1) / (kAsp * (t1 - t0))), c0 = Math.min(MFW - 1 - tk * t1, Math.max(-tk * t0, ((m.part || 0) + .5) * hw));
    for (let q = 0; q < M.w * M.h; q++) {
      const th = M.TH[q]; if (th !== th) continue;
      const x = M.x0 + q % M.w, y = M.y0 + ((q / M.w) | 0), a = A ? A[y * W + x] : 255; if (a < 8) continue;
      let uu;
      if (np >= 3) { const ax = c0 + th * tk; if (ax < 0 || ax > MFW - 1) continue; uu = (ax - off) / hw; }
      else if (hnd === 0) uu = (th + Math.PI / 2) / Math.PI;
      else { const d = -hnd > 0 ? Math.PI / 2 - th : th + Math.PI / 2; if (d > span + 1e-6) continue; const t = d / span; uu = hnd < 0 ? 1 - t : t; }
      const fx = Math.min(MFW - 1, Math.max(0, (off + uu * hw) | 0)), fy = Math.min(MFH - 1, Math.max(0, (M.V[q] * MFH) | 0)), j = (fy * MFW + fx) * 4, k = q * 4;
      o[k] = arteFrame[j]; o[k + 1] = arteFrame[j + 1]; o[k + 2] = arteFrame[j + 2]; o[k + 3] = arteFrame[j + 3] * .96 * a / 255;
    }
    const c = document.createElement('canvas'); c.width = M.w; c.height = M.h; c.getContext('2d').putImageData(id, 0, 0);
    g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(c, M.x0, M.y0); g.restore();
  }
  /* modo Curvas: um ponto por nó (t0…tn em cima, b0…bn embaixo), mover (✥) no centro */
  const envCentro = (e) => { const P = e.top.concat(e.bot); return [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length]; };
  function mugAlcas(m) {
    if (m.env) { const [cx, cy] = envCentro(m.env); return [['mover', cx, cy], ...m.env.top.map((p, i) => ['t' + i, p[0], p[1]]), ...m.env.bot.map((p, i) => ['b' + i, p[0], p[1]])]; }
    const o = hndOf(m) === 0 ? 1 : -hndOf(m), mid = (m.yTopC + m.yBotC) / 2, rz = Math.max(46, (m.yBotC - m.yTopC) * .16);
    return [['mover', m.cx, mid], ['Re', m.cx - m.R, mid], ['Rd', m.cx + m.R, mid], ['tC', m.cx, m.yTopC], ['tL', m.cx + o * m.R, m.yTopC - m.ryT],
      ['bC', m.cx, m.yBotC], ['bL', m.cx + o * m.R, m.yBotC - m.ryB], ['rot', m.cx, m.yTopC - m.ryT - rz]].map(([id, u, v]) => [id, ...mugImg(m, u, v)]);
  }
  function contornoCaneca(x, m) {
    x.beginPath();
    if (m.env) { const T = Envelope.curve(m.env.top), B = Envelope.curve(m.env.bot).reverse(); T.concat(B).forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); return; }
    for (let i = 0; i <= 40; i++) { const s = -1 + i / 20, k = Math.sqrt(Math.max(0, 1 - s * s)), [a, b] = mugImg(m, m.cx + s * m.R, m.yTopC - m.ryT * (1 - k)); i ? x.lineTo(a, b) : x.moveTo(a, b); }
    for (let i = 0; i <= 40; i++) { const s = 1 - i / 20, k = Math.sqrt(Math.max(0, 1 - s * s)), [a, b] = mugImg(m, m.cx + s * m.R, m.yBotC - m.ryB * (1 - k)); x.lineTo(a, b); }
    x.closePath();
  }
  function desenhaCanecas(x, k) {
    if (!E.mugs) return;
    E.mugs.forEach((m, i) => {
      const sel = i === E.mugSel; contornoCaneca(x, m);
      x.lineWidth = 3.5 * k; x.strokeStyle = '#fff'; x.stroke(); x.lineWidth = 1.8 * k; x.setLineDash(sel ? [] : [8 * k, 6 * k]); x.strokeStyle = sel ? '#873fa0' : '#666'; x.stroke(); x.setLineDash([]);
      x.fillStyle = sel ? '#873fa0' : '#666'; x.font = `bold ${15 * k}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (m.env) {                                               // modo Curvas: nós quadrados (o selecionado fica cheio)
        const bl = m.env.bot, [lx, ly] = [(bl[0][0] + bl[bl.length - 1][0]) / 2, Math.max(...bl.map((p) => p[1])) + 26];
        x.fillText(`Caneca ${i + 1} · curvas`, lx, ly);
        if (!sel) return;
        for (const [id, hx2, hy2] of mugAlcas(m)) {
          x.beginPath(); if (id === 'mover') x.arc(hx2, hy2, 10 * k, 0, 7); else x.rect(hx2 - 6 * k, hy2 - 6 * k, 12 * k, 12 * k);
          const on = id === E.noSel; x.fillStyle = id === 'mover' || on ? '#873fa0' : '#fff'; x.fill(); x.lineWidth = 2.2 * k; x.strokeStyle = id === 'mover' || on ? '#fff' : '#873fa0'; x.stroke();
          if (id === 'mover') { x.fillStyle = '#fff'; x.font = `bold ${12 * k}px sans-serif`; x.fillText('✥', hx2, hy2 + .5 * k); }
        }
        return;
      }
      const hx = mugImg(m, m.cx - hndOf(m) * -1 * (m.R + 26), (m.yTopC + m.yBotC) / 2);   // seta indicando o lado da alça
      const [lx, ly] = mugImg(m, m.cx, m.yBotC + 22); x.fillText(`Caneca ${i + 1}`, lx, ly + 6 * k); if (hndOf(m)) x.fillText(hndOf(m) > 0 ? '⟩ alça' : 'alça ⟨', hx[0] + hndOf(m) * 14 * k, hx[1]); else { const [ax, ay] = mugImg(m, m.cx, m.yTopC - m.ryT - 14); x.fillText('alça atrás', ax, ay); }
      if (!sel) return;
      const al = mugAlcas(m), r = al.find((a) => a[0] === 'rot'), tc = al.find((a) => a[0] === 'tC');
      x.beginPath(); x.moveTo(tc[1], tc[2]); x.lineTo(r[1], r[2]); x.lineWidth = 1.5 * k; x.strokeStyle = '#873fa0'; x.stroke();
      for (const [id, hx2, hy2] of al) {
        x.beginPath(); if (id === 'mover') x.rect(hx2 - 9 * k, hy2 - 9 * k, 18 * k, 18 * k); else x.arc(hx2, hy2, (id === 'rot' ? 10 : 7.5) * k, 0, 7);
        x.fillStyle = id === 'rot' ? '#873fa0' : '#fff'; x.fill(); x.lineWidth = 2.2 * k; x.strokeStyle = id === 'rot' ? '#fff' : '#873fa0'; x.stroke();
        if (id === 'rot') { x.fillStyle = '#fff'; x.font = `bold ${13 * k}px sans-serif`; x.fillText('↻', hx2, hy2 + .5 * k); }
        if (id === 'mover') { x.fillStyle = '#873fa0'; x.font = `bold ${12 * k}px sans-serif`; x.fillText('✥', hx2, hy2 + .5 * k); }
      }
    });
  }
  function alcaSob(x, y) { const m = E.mugs && E.mugs[E.mugSel]; if (!m) return null; const r = 13 / Z.z; for (const [id, hx, hy] of mugAlcas(m)) if (Math.hypot(hx - x, hy - y) < r) return id; return null; }
  function dentroEnv(e, x, y) { const P = Envelope.curve(e.top).concat(Envelope.curve(e.bot).reverse()); let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
  function canecaSob(x, y) { if (!E.mugs) return -1; for (let i = E.mugs.length - 1; i >= 0; i--) { const q = E.mugs[i]; if (q.env) { if (dentroEnv(q.env, x, y)) return i; continue; } const [u, v] = mugUp(q, x, y); if (Math.abs(u - q.cx) <= q.R && v >= q.yTopC - q.ryT && v <= q.yBotC) return i; } return -1; }
  function cursorCaneca(x, y) { const a = alcaSob(x, y); if (a && /^[tb]\d/.test(a)) return 'crosshair'; if (a) return { mover: 'move', Re: 'ew-resize', Rd: 'ew-resize', tC: 'ns-resize', bC: 'ns-resize', tL: 'ns-resize', bL: 'ns-resize', rot: 'grab' }[a]; return canecaSob(x, y) >= 0 ? 'move' : 'default'; }
  function mugDown(x, y) {
    if (!E.mugs || !E.mugs.length) { toast('Nenhuma caneca marcada ainda: use “Recalcular com IA” ou “+ Caneca”.'); return; }
    let id = alcaSob(x, y);
    if (!id) { const i = canecaSob(x, y); if (i < 0) return; E.mugSel = i; id = 'mover'; painelCanecas(); }
    if (/^[tb]\d/.test(id)) E.noSel = id;
    guardaCanecas(); drag = { t: 'mug', id, m0: JSON.parse(JSON.stringify(E.mugs[E.mugSel])), p0: [x, y] }; overlay();
  }
  /* duplo clique numa curva: novo ponto ali (modo Curvas). Duplo clique num ponto: remove (mínimo 2 por curva) */
  function mugDuplo(x, y) {
    const m = E.mugs && E.mugs[E.mugSel]; if (!m || !m.env) return false;
    const id = alcaSob(x, y);
    if (id && /^[tb]\d/.test(id)) { const L = m.env[id[0] === 't' ? 'top' : 'bot']; if (L.length <= 2) { toast('Cada curva precisa de pelo menos 2 pontos.'); return true; } guardaCanecas(); L.splice(+id.slice(1), 1); E.noSel = null; E.mugsMudou = E.dirty = true; painel(); render(); return true; }
    let melhor = null;
    for (const nome of ['top', 'bot']) { const C = Envelope.curve(m.env[nome], 16); C.forEach((p, k) => { const d = Math.hypot(p[0] - x, p[1] - y); if (!melhor || d < melhor.d) melhor = { d, nome, k, p }; }); }
    if (!melhor || melhor.d > 14 / Z.z) return false;
    const L = m.env[melhor.nome], pos = Math.min(L.length - 1, Math.floor(melhor.k / 16) + 1);
    guardaCanecas(); L.splice(pos, 0, [Math.round(melhor.p[0] * 10) / 10, Math.round(melhor.p[1] * 10) / 10]); E.noSel = melhor.nome[0] + pos; E.mugsMudou = E.dirty = true; painel(); render();
    return true;
  }

  function mugMove(x, y, fino) {
    const d = drag, m0 = d.m0, m = E.mugs[E.mugSel], [u, v] = mugUp(m0, x, y), [, v0] = mugUp(m0, d.p0[0], d.p0[1]), lim = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
    if (m.env) {
      const dx = x - d.p0[0], dy = y - d.p0[1];
      if (d.id === 'mover') { m.env.top = m0.env.top.map((p) => [p[0] + dx, p[1] + dy]); m.env.bot = m0.env.bot.map((p) => [p[0] + dx, p[1] + dy]); Object.assign(m, { cx: m0.cx + dx, yTopC: m0.yTopC + dy, yBotC: m0.yBotC + dy }); }
      else { const L = d.id[0] === 't' ? 'top' : 'bot', i = +d.id.slice(1), P0 = m0.env[L][i]; m.env[L][i] = fino ? [P0[0], P0[1] + dy] : [P0[0] + dx, P0[1] + dy]; }   // Shift: só na vertical
      E.mugsMudou = true; render(); return;
    }
    switch (d.id) {
      case 'mover': Object.assign(m, { cx: m0.cx + x - d.p0[0], yTopC: m0.yTopC + y - d.p0[1], yBotC: m0.yBotC + y - d.p0[1] }); break;
      case 'Re': case 'Rd': m.R = Math.max(12, Math.abs(u - m0.cx)); break;
      case 'tC': m.yTopC = Math.min(m0.yBotC - 24, m0.yTopC + v - v0); break;
      case 'bC': m.yBotC = Math.max(m0.yTopC + 24, m0.yBotC + v - v0); break;
      case 'tL': m.ryT = lim(m0.yTopC - v, 0, m0.R * .8); break;
      case 'bL': m.ryB = lim(m0.yBotC - v, 0, m0.R * .8); break;
      case 'rot': { const [px, py] = mugPiv(m0); let a = Math.atan2(x - px, py - y) * 180 / Math.PI; if (!fino && Math.abs(a) < 1) a = 0; m.rot = Math.round(a * 10) / 10; break; }
    }
    E.mugsMudou = true; render();
  }
  const arred = (m) => { for (const k of ['cx', 'R', 'yTopC', 'ryT', 'yBotC', 'ryB']) m[k] = Math.round(m[k] * 10) / 10; m.rot = Math.round((m.rot || 0) * 100) / 100; if (m.env) for (const L of [m.env.top, m.env.bot]) L.forEach((p) => { p[0] = Math.round(p[0] * 10) / 10; p[1] = Math.round(p[1] * 10) / 10; }); return m; };
  /* comandos de texto no modo Curvas: as mesmas operações aplicadas aos pontos */
  function opsCurvas(m, campo, d) {
    const e = m.env, all = e.top.concat(e.bot), [cx, cy] = envCentro(e);
    const curva = (L, dd) => { const a = L[0], b = L[L.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1; L.forEach((p) => { const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2, k = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)); p[1] += dd * k; }); };
    switch (campo) {
      case 'x': all.forEach((p) => { p[0] += d; }); break; case 'y': all.forEach((p) => { p[1] += d; }); break;
      case 'largura': { const W0 = Math.max(...all.map((p) => p[0])) - Math.min(...all.map((p) => p[0])), f = (W0 + d) / (W0 || 1); all.forEach((p) => { p[0] = cx + (p[0] - cx) * f; }); break; }
      case 'altura': e.top.forEach((p) => { p[1] -= d / 2; }); e.bot.forEach((p) => { p[1] += d / 2; }); break;
      case 'topo': e.top.forEach((p) => { p[1] += d; }); break; case 'base': e.bot.forEach((p) => { p[1] += d; }); break;
      case 'curvaTopo': curva(e.top, d); break; case 'curvaBase': curva(e.bot, d); break;
      case 'giro': { const f = d * Math.PI / 180, c = Math.cos(f), sn = Math.sin(f); all.forEach((p) => { const dx = p[0] - cx, dy = p[1] - cy; p[0] = cx + dx * c - dy * sn; p[1] = cy + dx * sn + dy * c; }); break; }
      default: return false;
    }
    return true;
  }
  function mugFim() { E.mugs.forEach(arred); E.dirty = true; painel(); render(); }

  /* comandos de texto: frases simples são entendidas aqui mesmo; o resto vai para a IA de texto (Groq) */
  const NOMES_OP = { x: 'horizontal', y: 'vertical', largura: 'largura', altura: 'altura', topo: 'borda de cima', base: 'borda de baixo', curvaTopo: 'curva de cima', curvaBase: 'curva de baixo', giro: 'giro' };
  function entenderLocal(txt) {
    const t = txt.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(), m = E.mugs[E.mugSel], Hm = m.yBotC - m.yTopC, Wm = 2 * m.R;
    let caneca = 'sel';
    if (/\b(ambas|as duas|todas|as canecas)\b/.test(t)) caneca = 'todas';
    else { const c = t.match(/caneca\s*(\d)/); if (c) caneca = +c[1]; else if (/caneca da esquerda/.test(t)) caneca = 1; else if (/caneca da direita/.test(t)) caneca = E.mugs.length; }
    const t2 = t.replace(/caneca\s*(da|\d)\s*(esquerda|direita)?/g, ' ');
    if (/\b(e|depois|tambem|mas)\b|,|;/.test(t2)) return null;            // frase composta: a IA entende melhor
    const num = t2.match(/(-?\d+(?:[.,]\d+)?)\s*(px|%|graus?|°|mm|cm|[a-z]+)?/), val = num ? Math.abs(parseFloat(num[1].replace(',', '.'))) : null;
    if (num && num[2] && !/^(px|%|graus?|°|mm|cm)$/.test(num[2]) && !/^(para|pra|a|e)$/.test(num[2])) return null;  // unidade desconhecida: a IA decide
    const pxMM = Hm * (1 - M_M0 - M_M1) / 95;                // a área de impressão tem 95 mm de altura
    const qt = (base, pad) => (val == null ? base * pad : num[2] === '%' ? base * val / 100 : num[2] === 'mm' ? val * pxMM : num[2] === 'cm' ? val * 10 * pxMM : val);
    const ops = []; let alca = null;
    const mais = /(aument|maior|amplia|cresc|alarg|estic|mais (larg|alt|comprid))/.test(t2) && !/(curva|borda|topo|base)/.test(t2), menos = /(diminu|menor|reduz|estreit|encolh|menos (larg|alt|comprid))/.test(t2) && !/(curva|borda|topo|base)/.test(t2);
    if (/alca/.test(t2) && /(esquerda|direita|atras|escondida|sem alca)/.test(t2) && !/(mov|desloc|empurr|lev|pass|arrast)/.test(t2)) alca = /(atras|escondida)/.test(t2) ? 'atras' : /esquerda/.test(t2) ? 'esquerda' : 'direita';
    else if (/(gir|rotac|inclin|tort)/.test(t2)) { const g = val == null ? 1 : val; ops.push({ campo: 'giro', delta: /(esquerda|anti)/.test(t2) ? -g : g }); }
    else if (mais || menos) {
      const sg = mais ? 1 : -1, larg = /(larg|estreit)/.test(t2), alt = /(altura|alta|comprid)/.test(t2);
      if (larg || !alt) ops.push({ campo: 'largura', delta: sg * qt(Wm, .04) });
      if (alt || !larg) ops.push({ campo: 'altura', delta: sg * qt(Hm, .04) });
    } else {
      const parte = /(topo|borda de cima|parte de cima|superior)/.test(t2) ? 'topo' : /(base|borda de baixo|parte de baixo|inferior)/.test(t2) ? 'base' : null;
      if (/(sub|para cima|pra cima|acima|levant)/.test(t2)) ops.push({ campo: parte || 'y', delta: -qt(Hm, .02) });
      else if (/(desc|para baixo|pra baixo|abaix)/.test(t2)) ops.push({ campo: parte || 'y', delta: qt(Hm, .02) });
      else if (/esquerda/.test(t2)) ops.push({ campo: 'x', delta: -qt(Wm, .02) });
      else if (/direita/.test(t2)) ops.push({ campo: 'x', delta: qt(Wm, .02) });
    }
    return ops.length || alca ? { caneca, ops, alca } : null;
  }
  /* converte o valor dito pelo usuário (px, %, mm, cm, graus) em pixels da foto — a conta é feita aqui, não pela IA */
  function pxDe(m, op) {
    const v = +op.valor; if (!isFinite(v)) return NaN; const u = String(op.unidade || 'px').toLowerCase(), Hm = m.yBotC - m.yTopC, Wm = 2 * m.R;
    if (op.campo === 'giro') return v;
    const base = /^(x|largura)$/.test(op.campo) ? Wm : /^curva/.test(op.campo) ? m.R : Hm, pxMM = Hm * (1 - M_M0 - M_M1) / 95;
    return u === '%' ? base * v / 100 : u === 'mm' ? v * pxMM : u === 'cm' ? v * 10 * pxMM : v;
  }
  /* desfazer os ajustes da área da arte (comandos, alças, recalcular, + e −) */
  let mugHist = [];
  function guardaCanecas() { mugHist.push(JSON.stringify(E.mugs)); if (mugHist.length > 20) mugHist.shift(); $('mugUndo').disabled = false; }
  $('mugUndo').onclick = () => { if (!mugHist.length) return; E.mugs = JSON.parse(mugHist.pop()); E.mugSel = Math.min(E.mugSel, Math.max(0, E.mugs.length - 1)); E.mugsMudou = true; E.dirty = true; $('mugUndo').disabled = !mugHist.length; $('mugStatus').textContent = 'Último ajuste desfeito.'; painel(); render(); };
  function aplicarOps(j) {
    const n = E.mugs.length, c = j.caneca;
    const alvo = c === 'todas' ? E.mugs.map((_, i) => i) : (typeof c === 'number' || /^\d+$/.test(String(c))) ? [Math.min(n, Math.max(1, +c)) - 1] : [E.mugSel];
    const feito = [];
    for (const i of alvo) {
      const m = E.mugs[i], antes = feito.length;
      for (const op of j.ops || []) {
        let d = op.delta != null ? +op.delta : pxDe(m, op); if (!isFinite(d) || !d) continue;
        d = op.campo === 'giro' ? Math.max(-45, Math.min(45, d)) : Math.max(-600, Math.min(600, d));
        if (m.env) { if (opsCurvas(m, op.campo, d)) feito.push(`${NOMES_OP[op.campo]} ${d > 0 ? '+' : ''}${op.campo === 'giro' ? d.toFixed(1) + '°' : Math.round(d) + ' px'}`); continue; }
        switch (op.campo) {
          case 'x': m.cx += d; break; case 'y': m.yTopC += d; m.yBotC += d; break;
          case 'largura': m.R = Math.max(12, m.R + d / 2); break; case 'altura': m.yTopC -= d / 2; m.yBotC += d / 2; break;
          case 'topo': m.yTopC = Math.min(m.yBotC - 24, m.yTopC + d); break; case 'base': m.yBotC = Math.max(m.yTopC + 24, m.yBotC + d); break;
          case 'curvaTopo': m.ryT = Math.max(0, Math.min(m.R * .8, m.ryT + d)); break; case 'curvaBase': m.ryB = Math.max(0, Math.min(m.R * .8, m.ryB + d)); break;
          case 'giro': m.rot = (m.rot || 0) + d; break; default: continue;
        }
        feito.push(`${NOMES_OP[op.campo]} ${d > 0 ? '+' : ''}${op.campo === 'giro' ? d.toFixed(1) + '°' : Math.round(d) + ' px'}`);
      }
      if (j.alca === 'esquerda' || j.alca === 'direita') { m.handle = j.alca === 'esquerda' ? -1 : 1; m.half = m.handle > 0 ? 1 : 0; feito.push('alça à ' + j.alca); }
      else if (j.alca === 'atras') { m.handle = 0; feito.push('alça atrás'); }
      arred(m);
      if (alvo.length > 1 && feito.length > antes) feito.splice(antes, feito.length - antes, `caneca ${i + 1}: ${feito.slice(antes).join(', ')}`);
    }
    return { feito, alvo };
  }
  async function comandoCaneca() {
    const txt = $('mugCmd').value.trim(); if (!txt || !E.mugs || !E.mugs.length) return;
    $('mugCmdBtn').disabled = true; let j = entenderLocal(txt), quem = 'local';
    if (!j) {
      $('mugStatus').textContent = 'A IA está interpretando o comando…';
      try { j = await IA.comandoCaneca(txt, E.mugs, E.mugSel, E.W, E.H); quem = 'ia'; } catch (e) { j = null; $('mugStatus').textContent = 'IA de texto indisponível (' + e.message + ').'; }
    }
    $('mugCmdBtn').disabled = false;
    if (!j) { if (quem === 'local' && !$('mugStatus').textContent.startsWith('IA')) $('mugStatus').textContent = ''; toast('Não entendi o comando. Ex.: “suba 10 px”, “mais larga 5%”, “gire 2 graus para a direita”, “alça à esquerda”.', true); return; }
    guardaCanecas(); const r = aplicarOps(j);
    if (!r.feito.length) { mugHist.pop(); $('mugUndo').disabled = !mugHist.length; $('mugStatus').textContent = 'Nada para mudar nesse comando.'; return; }
    E.mugsMudou = true; E.dirty = true; if (tool !== 'zona') setTool('zona');
    $('mugStatus').textContent = `${quem === 'ia' ? 'IA' : 'Entendi'}: ${r.alvo.length > 1 ? '' : 'caneca ' + (r.alvo[0] + 1) + ' → '}${r.feito.join(' · ')}. Não era isso? Clique em ↶ Desfazer.`;
    $('mugCmd').value = ''; painel(); render();
  }
  function painelCanecas() {
    const c = E.sc && E.sc.kind === 'c'; $('cardCanecas').hidden = !c; if (!c) return;
    const n = E.mugs.length; if (E.mugSel >= n) E.mugSel = Math.max(0, n - 1);
    $('mugLista').innerHTML = n ? E.mugs.map((m, i) => `<button type="button" class="chip${i === E.mugSel ? ' on' : ''}" data-i="${i}">Caneca ${i + 1}</button>`).join('') : '<span class="hint">Nenhuma caneca marcada.</span>';
    const m = E.mugs[E.mugSel];
    $('mugAlca').disabled = $('mugDel').disabled = !m; $('mugAlca').textContent = m ? `Alça: ${['esquerda', 'atrás', 'direita'][hndOf(m) + 1]} ⇄` : 'Alça';
    $('mugCurvas').disabled = !m; $('mugCurvas').textContent = m && m.env ? '◯ Voltar ao cilindro' : '✎ Editar com curvas (pontos)';
    $('mugCurvasDica').hidden = !(m && m.env);
    $('mugCmdBtn').disabled = !n; $('mugReset').disabled = !(E.sc.base && E.sc.base.mugs) || JSON.stringify(E.mugs) === JSON.stringify(E.sc.base.mugs);
  }
  $('mugLista').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; E.mugSel = +b.dataset.i; painelCanecas(); if (tool !== 'zona') setTool('zona'); else render(); };
  $('mugAlca').onclick = () => { const m = E.mugs[E.mugSel]; if (!m) return; guardaCanecas(); m.handle = { '-1': 1, '1': 0, '0': -1 }[hndOf(m)]; m.half = m.handle > 0 ? 1 : 0; /* direita → atrás → esquerda */ E.mugsMudou = true; E.dirty = true; painel(); render(); };
  $('mugAdd').onclick = () => {
    const b = E.mugs[E.mugSel], W = E.W, H = E.H;
    const m = b ? { ...b, cx: Math.min(W - b.R, b.cx + b.R * 2.3), handle: 1, half: 1 } : { cx: W / 2, R: Math.round(W * .15), yTopC: Math.round(H * .36), ryT: Math.round(W * .015), yBotC: Math.round(H * .74), ryB: Math.round(W * .03), rot: 0, handle: 1, half: 1 };
    guardaCanecas(); E.mugs.push(arred(m)); E.mugSel = E.mugs.length - 1; E.mugsMudou = true; E.dirty = true; if (tool !== 'zona') setTool('zona'); painel(); render();
  };
  $('mugDel').onclick = () => { if (!E.mugs[E.mugSel]) return; guardaCanecas(); E.mugs.splice(E.mugSel, 1); E.mugSel = Math.max(0, E.mugSel - 1); E.mugsMudou = true; E.dirty = true; painel(); render(); };
  $('mugCurvas').onclick = () => {
    const m = E.mugs[E.mugSel]; if (!m) return; guardaCanecas();
    if (m.env) { delete m.env; E.noSel = null; }
    else { const [t0, t1] = Envelope.arco(hndOf(m), M_GAP); m.env = Envelope.fromCylinder(m, t0, t1, 7); if (tool !== 'zona') setTool('zona'); }
    E.mugsMudou = E.dirty = true; painel(); render();
  };
  $('mugIA').onclick = () => {
    if (!E.alpha.some((v) => v > 127)) { toast('Crie a máscara primeiro (Reconhecer produto): a área da arte é calculada a partir dela.', true); return; }
    const g = MugFit.calcular(E.alpha, E.W, E.H, (E.mugs && E.mugs.length) || E.sc.qtd || 0);
    if (!g.length) { toast('Não encontrei canecas na máscara.', true); return; }
    guardaCanecas(); E.mugs = g; E.mugSel = 0; E.mugsMudou = true; E.dirty = true; if (tool !== 'zona') setTool('zona'); painel(); render();
    toast(`Área da arte calculada para ${g.length} caneca(s) ✓ Confira na prévia e ajuste se precisar.`);
  };
  $('mugReset').onclick = () => { if (!E.sc.base || !E.sc.base.mugs) return; guardaCanecas(); E.mugs = JSON.parse(JSON.stringify(E.sc.base.mugs)); E.mugSel = 0; E.mugsMudou = true; E.dirty = true; painel(); render(); };
  $('mugCmdBtn').onclick = comandoCaneca;
  $('mugCmd').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); comandoCaneca(); } };

  /* ================= zoom / pan / ferramentas ================= */
  const Z = { z: 1, tx: 0, ty: 0 };
  function aplicaZ() { $('board').style.transform = `translate(${Z.tx}px,${Z.ty}px) scale(${Z.z})`; $('cv').style.imageRendering = Z.z >= 3 ? 'pixelated' : 'auto'; $('zVal').textContent = Math.round(Z.z * 100) + '%'; overlay(); }
  function fit() { if (!E.key) return; const r = $('stage').getBoundingClientRect(); Z.z = Math.min(r.width / E.W, r.height / E.H) * .96; Z.tx = (r.width - E.W * Z.z) / 2; Z.ty = (r.height - E.H * Z.z) / 2; aplicaZ(); }
  function zoomEm(f, cx, cy) { const r = $('stage').getBoundingClientRect(); cx = cx ?? r.width / 2; cy = cy ?? r.height / 2; const nz = Math.min(40, Math.max(.1, Z.z * f)); Z.tx = cx - (cx - Z.tx) * nz / Z.z; Z.ty = cy - (cy - Z.ty) * nz / Z.z; Z.z = nz; aplicaZ(); }
  $('zIn').onclick = () => zoomEm(1.25); $('zOut').onclick = () => zoomEm(.8); $('zFit').onclick = fit; addEventListener('resize', fit);
  $('stage').addEventListener('wheel', (e) => { if (!E.key) return; e.preventDefault(); const r = $('stage').getBoundingClientRect(); zoomEm(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const pt = (e) => { const r = $('stage').getBoundingClientRect(); return [(e.clientX - r.left - Z.tx) / Z.z, (e.clientY - r.top - Z.ty) / Z.z]; };
  function setTool(t) { if (E.camada === 'recorte' && (t === 'zona' || t === 'ajuste')) { toast('Termine o recorte (Aplicar ou Cancelar) antes de usar esta ferramenta.'); return; } if (t === 'ajuste' && !E.recorte) { toast('O ajuste de modelo e fundo é para cenários recortados (imagem sem fundo).', true); return; } const antes = tool; tool = t; ov.style.cursor = ''; if (E.key && E.sc && E.sc.kind === 'c' && (t === 'zona' || antes === 'zona')) render(); /* a prévia da arte entra/sai junto com a ferramenta */ document.querySelectorAll('.tools button').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); $('stage').classList.toggle('pan', t === 'mao'); overlay(); }
  document.querySelector('.tools').onclick = (e) => { const b = e.target.closest('button'); if (b) setTool(b.dataset.t); };
  $('brush').oninput = (e) => { $('brushV').textContent = e.target.value; overlay(); };
  const tamPincel = (d) => { const b = $('brush'), v = +b.value, n = d > 0 ? (v < 10 ? v + 1 : Math.round(v * 1.15)) : (v <= 10 ? v - 1 : Math.round(v / 1.15)); b.value = Math.max(+b.min, Math.min(+b.max, n)); b.oninput({ target: b }); };
  const opcoesPincel = () => { $('sensBox').hidden = !$('brushSmart').checked; $('tolBox').hidden = !$('brushCor').checked; };
  $('brushSmart').addEventListener('change', opcoesPincel); $('brushCor').addEventListener('change', opcoesPincel); opcoesPincel();
  $('brushSens').oninput = (e) => { $('brushSensV').textContent = e.target.value; };
  $('brushTol').oninput = (e) => { $('brushTolV').textContent = e.target.value; };
  /* "só cor parecida": cor amostrada (média 3x3) onde a pincelada começa */
  let corAlvo = null;
  function amostraCor(x, y) {
    if (!$('brushCor').checked) { corAlvo = null; return; }
    const D = Dm(), W = E.W, H = E.H, X = Math.floor(x), Y = Math.floor(y); let r = 0, g = 0, b = 0, n = 0;
    for (let yy = Math.max(0, Y - 1); yy <= Math.min(H - 1, Y + 1); yy++) for (let xx = Math.max(0, X - 1); xx <= Math.min(W - 1, X + 1); xx++) { const j = (yy * W + xx) * 4; r += D[j]; g += D[j + 1]; b += D[j + 2]; n++; }
    corAlvo = n ? [r / n, g / n, b / n] : null;
  }

  let drag = null, espaco = false;
  const ov = $('ov');
  ov.addEventListener('contextmenu', (e) => e.preventDefault());
  ov.addEventListener('pointerdown', (e) => {
    if (!E.key) return; ov.setPointerCapture(e.pointerId); const [x, y] = pt(e);
    if (tool === 'mao' || espaco || e.button === 1) { drag = { t: 'pan', sx: e.clientX, sy: e.clientY, tx: Z.tx, ty: Z.ty }; return; }
    if (tool === 'ajuste') { if (E.recorte) iniciaAjuste(x, y); return; }
    if (tool === 'zona' && E.sc.kind === 'c' && E.camada !== 'recorte') { mugDown(x, y); return; }
    if (x < 0 || y < 0 || x >= E.W || y >= E.H) return;
    if (E.camada === 'recorte') {
      if (e.button === 2 || ((tool === 'pos' || tool === 'neg') && e.altKey)) { let k = -1, bd = 30 / Z.z; E.rc.pts.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; k = i; } }); if (k >= 0) { E.rc.pts.splice(k, 1); rcRefazer(); } return; }
      if (tool === 'pos' || tool === 'neg') { E.rc.pts.push([Math.round(x), Math.round(y), tool === 'pos' ? 1 : 0]); overlay(); rcRefazer(); return; }
      if (tool === 'add' || tool === 'del') { E.rc.add = Uint8Array.from(E.rc.add); E.rc.del = Uint8Array.from(E.rc.del); drag = { t: 'brush', last: [x, y] }; amostraCor(x, y); pinta(x, y, x, y); return; }
      return;
    }
    if (e.button === 2 || ((tool === 'pos' || tool === 'neg') && e.altKey)) {          // apaga o ponto manual mais próximo
      let k = -1, bd = 30 / Z.z; E.manPts.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; k = i; } });
      if (k >= 0) { E.manPts.splice(k, 1); refazerPontos(); } return;
    }
    if (tool === 'pos' || tool === 'neg') { const X = Math.round(x), Y = Math.round(y); E.manPts.push(tool === 'pos' ? [X, Y, 1, grupoDe(X, Y)] : [X, Y, 0, -1]); overlay(); refazerPontos(); return; }
    if (tool === 'add' || tool === 'del') { E.addL = Uint8Array.from(E.addL); E.delL = Uint8Array.from(E.delL); drag = { t: 'brush', last: [x, y] }; amostraCor(x, y); pinta(x, y, x, y); return; }
    if (tool === 'zona' && E.sc.kind === 'g') { drag = { t: 'zona', x0: x, y0: y }; }
  });
  ov.addEventListener('pointermove', (e) => {
    if (!E.key) return; const [x, y] = pt(e); cursor = [x, y];
    if (!drag) { if (tool === 'add' || tool === 'del') overlay(); if (tool === 'ajuste') ov.style.cursor = cursorAjuste(x, y); if (tool === 'zona' && E.sc.kind === 'c') ov.style.cursor = cursorCaneca(x, y); return; }
    if (drag.t === 'ajuste') { moveAjuste(x, y, e.shiftKey); return; }
    if (drag.t === 'mug') { mugMove(x, y, e.shiftKey); return; }
    if (drag.t === 'pan') { Z.tx = drag.tx + e.clientX - drag.sx; Z.ty = drag.ty + e.clientY - drag.sy; aplicaZ(); }
    else if (drag.t === 'brush') { pinta(drag.last[0], drag.last[1], x, y); drag.last = [x, y]; }
    else if (drag.t === 'zona') { const a = Math.max(0, Math.min(drag.x0, x)) / E.W, b = Math.max(0, Math.min(drag.y0, y)) / E.H, c = Math.min(E.W, Math.max(drag.x0, x)) / E.W, d = Math.min(E.H, Math.max(drag.y0, y)) / E.H; zDrag = [a, b, c - a, d - b]; overlay(); }
  });
  const fim = () => {
    if (!drag) return;
    if (drag.t === 'ajuste') { fimAjuste(); drag = null; overlay(); return; }
    if (drag.t === 'mug') { drag = null; mugFim(); return; }
    if (drag.t === 'brush') { if (E.camada === 'recorte') { rcRelatorio(); render(); } else { E.dirty = true; push(); painel(); render(); } }
    if (drag.t === 'zona' && zDrag && zDrag[2] > .03 && zDrag[3] > .03) { E.zona = zDrag.map((v) => Math.round(v * 1e4) / 1e4); E.dirty = true; push(); painel(); }
    zDrag = null; drag = null; overlay();
  };
  ov.addEventListener('dblclick', (e) => { if (tool !== 'zona' || !E.sc || E.sc.kind !== 'c') return; const [x, y] = pt(e); if (mugDuplo(x, y)) e.preventDefault(); });
  ov.addEventListener('pointerup', fim); ov.addEventListener('pointercancel', fim); ov.addEventListener('pointerleave', () => { cursor = null; overlay(); });

  /* ponto positivo novo: perto da máscara = reforça a parte mais próxima; longe = parte nova (segmentada à parte) */
  const novoGrupo = () => 1 + Math.max(0, ...E.autoPts.concat(E.manPts).map((p) => p[3] || 0));
  function grupoDe(x, y) {
    const pos = E.autoPts.concat(E.manPts).filter((p) => p[2] === 1);
    if (!pos.length) return 0;
    let perto = E.alpha[y * E.W + x] > 127;
    if (!perto) { const R = 30; for (let yy = Math.max(0, y - R); yy < Math.min(E.H, y + R) && !perto; yy += 3) for (let xx = Math.max(0, x - R); xx < Math.min(E.W, x + R); xx += 3) if (E.alpha[yy * E.W + xx] > 127) { perto = true; break; } }
    if (!perto) return novoGrupo();
    let g = 0, bd = 1e9; for (const p of pos) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; g = p[3] || 0; } }
    return g;
  }
  /* pincel macio; "respeitar bordas" = incluir só onde parece tecido / tirar só onde não parece */
  function pinta(xa, ya, xb, yb) {
    const rcm = E.camada === 'recorte', r = +$('brush').value, smart = $('brushSmart').checked && !rcm, fab = smart ? fabDe() : null, W = E.W, H = E.H, add = tool === 'add',
      L1 = rcm ? (add ? E.rc.add : E.rc.del) : (add ? E.addL : E.delL), L2 = rcm ? (add ? E.rc.del : E.rc.add) : (add ? E.delL : E.addL);
    // pincel duro (1 a 2): pixel a pixel, mede pelo centro do pixel e sempre pinta o pixel sob o cursor
    const duro = r < 3, rr = duro ? Math.max(.5, r - .5) : r, R = Math.ceil(rr) + 1;
    // rigor das bordas: 5 = comportamento original; maior = respeita mais o tecido
    const sh = (+$('brushSens').value - 5) * .06, ca = (v) => Math.max(.02, Math.min(.98, v)), aA = ca(.25 + sh), aB = ca(.55 + sh), dA = ca(.35 - sh), dB = ca(.7 - sh);
    const cor = corAlvo && $('brushCor').checked ? corAlvo : null, Dc = cor ? Dm() : null, T = (+$('brushTol').value) * 3;
    const n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) / (rr * .3)));
    for (let s = 0; s <= n; s++) {
      const cx = xa + (xb - xa) * s / n, cy = ya + (yb - ya) * s / n, fx = Math.floor(cx), fy = Math.floor(cy);
      for (let y = Math.max(0, fy - R); y < Math.min(H, fy + R + 1); y++) for (let x = Math.max(0, fx - R); x < Math.min(W, fx + R + 1); x++) {
        let v;
        if (duro) { if (Math.hypot(x + .5 - cx, y + .5 - cy) > rr && !(x === fx && y === fy)) continue; v = 1; }
        else { const d = Math.hypot(x - cx, y - cy); if (d > r) continue; v = Math.min(1, (r - d) / (r * .3)); }
        const i = y * W + x;
        if (fab) v *= add ? O.sm(aA, aB, fab.F[i]) : 1 - O.sm(dA, dB, fab.F[i]);
        if (cor) { const j = i * 4, rm = (Dc[j] + cor[0]) / 2, dr = Dc[j] - cor[0], dg = Dc[j + 1] - cor[1], db = Dc[j + 2] - cor[2]; const dc = Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db); v *= 1 - O.sm(T * .6, T, dc); }
        if (v <= 0) continue;
        const q = Math.round(v * 255); if (q > L1[i]) L1[i] = q; if (255 - q < L2[i]) L2[i] = 255 - q;
      }
    }
    if (rcm) rcCompor(); else { compor(); E.alphaVer = (E.alphaVer || 0) + 1; } render();
  }

  /* ================= separar do fundo (camada de recorte) ================= */
  /* Transforma um cenário existente em recorte SEM mudar nada de lugar: o produto (e a pessoa, a mão, a mesa… o que
     você decidir manter) continua exatamente onde estava, então a área da estampa / a geometria das canecas e a
     máscara de cor continuam valendo. Só o fundo passa a ser trocável. */
  function rcCompor() { const N = E.W * E.H, A = E.rc.A, a = E.rc.auto, ad = E.rc.add, de = E.rc.del; for (let i = 0; i < N; i++) { let v = a ? a[i] : 0; const d = 255 - de[i]; if (d < v) v = d; if (ad[i] > v) v = ad[i]; A[i] = v; } }
  function rcEntrar() {
    if (!E.key) return;
    if (E.sc.kind === 'g' && E.recorte) { toast('Este cenário já é um recorte: troque o fundo no painel “Fundos do cenário”.'); return; }
    if (E.sc.nativaSemFundo) { toast('Esta cena de caneca já é sem fundo.'); return; }
    if (E.dirty && !confirm('Salve antes? As alterações da máscara continuam, mas é mais seguro salvar antes de separar do fundo. Continuar mesmo assim?')) return;
    const N = E.W * E.H;
    E.rc = { pts: [], autoPts: [], box: null, auto: E.mugRecorte ? Uint8Array.from(E.mugRecorte) : null, add: new Uint8Array(N), del: new Uint8Array(N), A: new Uint8Array(N) };
    rcCompor(); E.camada = 'recorte'; $('panel').classList.add('rc'); if (!['pos', 'neg', 'add', 'del', 'mao'].includes(tool)) setTool('pos');
    $('rcInfo').textContent = E.sc.kind === 'c' ? 'Escolha o que fica: as canecas (e, se quiser, a mesa, a mão…). A geometria da arte não muda.' : 'Escolha o que fica: a pessoa com o produto (ou só o produto). A área da estampa não muda.';
    rcRelatorio(); render();
    if (!E.rc.auto) rcAuto();
  }
  function rcSair() { E.camada = 'mascara'; E.rc = null; $('panel').classList.remove('rc'); painel(); render(); }
  function rcRelatorio() {
    if (!E.rc) return; let n = 0; for (const v of E.rc.A) if (v > 127) n++;
    $('rcRel').textContent = n ? `Fica ${Math.round(100 * n / E.rc.A.length)}% da foto. Verde = fica; escurecido = vira fundo trocável.` : 'Nada selecionado ainda.';
    $('rcAplicar').disabled = !n;
  }
  async function rcAuto() {
    if (!(await iaPronta())) return;
    const W = E.W, H = E.H, N = W * H, prod = Uint8Array.from(E.alpha, (v) => v > 127 ? 1 : 0);
    let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let i = 0; i < N; i++) if (prod[i]) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { toast('Crie a máscara do produto antes (ela guia o recorte).', true); return; }
    busy(true, 'IA separando do fundo…');
    try {
      // pontos dentro do produto (espalhados) + caixa em volta: na camiseta a caixa sobe para pegar a pessoa inteira
      const core = O.erode(prod, W, H, 10), pts = [], sep = Math.max(60, Math.sqrt((x1 - x0) * (y1 - y0)) * .25);
      for (let y = y0; y <= y1 && pts.length < 6; y += 23) for (let x = x0; x <= x1 && pts.length < 6; x += 23) if (core[y * W + x] && pts.every((p) => Math.hypot(p[0] - x, p[1] - y) > sep)) pts.push([x, y, 1]);
      const bw = x1 - x0, bh = y1 - y0, caneca = E.sc.kind === 'c';
      const box = caneca ? [Math.max(0, x0 - bw * .08), Math.max(0, y0 - bh * .08), Math.min(W - 1, x1 + bw * .08), Math.min(H - 1, y1 + bh * .08)]
        : [Math.max(0, x0 - bw * .5), Math.max(0, y0 - bh * 1.1), Math.min(W - 1, x1 + bw * .5), H - 1];
      E.rc.autoPts = pts; E.rc.box = box;
      await rcRefazer(true);
    } catch (e) { toast(e.message, true); }
    busy(false);
  }
  async function rcRefazer(silencioso) {
    if (!(await iaPronta())) return;
    const W = E.W, H = E.H, rc = E.rc, P = rc.autoPts.concat(rc.pts);
    if (!P.some((p) => p[2] === 1)) { rc.auto = null; rcCompor(); rcRelatorio(); render(); return; }
    if (!silencioso) status('Atualizando o recorte…');
    const pts = P.concat(rc.box ? [[rc.box[0], rc.box[1], 2], [rc.box[2], rc.box[3], 3]] : []);
    // entre as opções da IA, fica a MAIS COMPLETA que contém o produto inteiro (ex.: a pessoa toda, não só a camiseta),
    // sem tomar a foto inteira. Com pontos manuais, vale a opção que a IA julga melhor (ela segue seus pontos).
    let M;
    if (!rc.pts.length) {
      const ops = await Sam.segment(pts, true), N = W * H, prodN = E.alpha.reduce((n, v) => n + (v > 127 ? 1 : 0), 0);
      const boxA = rc.box ? (rc.box[2] - rc.box[0]) * (rc.box[3] - rc.box[1]) : N;
      let best = null;
      for (const o of ops) {
        const B = O.toBin(o.logits); let area = 0, dentro = 0; for (let i = 0; i < N; i++) if (B[i]) { area++; if (E.alpha[i] > 127) dentro++; }
        const ok = dentro >= prodN * .9 && area <= boxA * .85 && o.iou > .5;
        const sc = ok ? area : -1e9 + o.iou;
        if (!best || sc > best.sc) best = { B, sc };
      }
      M = best.B;
    } else M = O.toBin((await Sam.segment(pts)).logits);
    for (let i = 0; i < M.length; i++) if (E.alpha[i] > 127) M[i] = 1;          // o produto sempre fica
    rc.auto = O.finish(M, E.D, W, H, null, { alcance: 0, suavidade: 2, produtos: 1 }).alpha;
    rcCompor(); rcRelatorio(); render(); if (!silencioso) status('');
  }
  async function rcAplicar() {
    const W = E.W, H = E.H, A = Uint8Array.from(E.rc.A);
    if (E.sc.kind === 'c') {                                   // caneca: o site já sabe trocar fundo de cena recortada
      E.mugRecorte = A; E.mugRecMudou = true; E.dirty = true; rcSair();
      toast('Recorte aplicado ✓ Salve e publique: no site, esta cena ganha a opção de fundo (Original, cores, efeitos, imagem).'); return;
    }
    busy(true, 'Aplicando o recorte…');
    // foto original vira o fundo "Original" (mesma posição, então nada muda até o cliente escolher outro fundo)
    const oc = document.createElement('canvas'); oc.width = W; oc.height = H; oc.getContext('2d').drawImage(E.img, 0, 0);
    const cut = document.createElement('canvas'); cut.width = W; cut.height = H; const cg = cut.getContext('2d', { willReadFrequently: true }); cg.drawImage(oc, 0, 0);
    const id = cg.getImageData(0, 0, W, H); for (let i = 0; i < W * H; i++) id.data[i * 4 + 3] = Math.min(id.data[i * 4 + 3], A[i]); cg.putImageData(id, 0, 0);
    const bgBlob = await canvasBlob(oc, 'image/webp', .92), im = await loadImg(URL.createObjectURL(bgBlob));
    const orig = document.createElement('canvas'); orig.width = W; orig.height = H; orig.getContext('2d').drawImage(cut, 0, 0);
    Object.assign(E, { cutOrig: orig, cutOrigBlob: await canvasBlob(orig, 'image/png'), modelo: { x: 0, y: 0, w: W }, cutMudou: true, img: document.createElement('canvas') });
    E.img.width = W; E.img.height = H;
    const fundos = [{ id: 'f1', nome: 'Original', img: true, _im: im, bgBlob, cor: '#d9d2cb', bx: 0, by: 0, bw: W, desfoque: 0, sombra: 0 }, { ...fundoPadrao(2), nome: 'Sem fundo' }];
    rcSair(); prepararRecorte(cut, null, fundos);
    E.ver = 'r' + Date.now(); E.dirty = true; compor(); push(); painel(); render(); prepararIA(); busy(false);
    toast('Recorte aplicado ✓ O fundo “Original” mantém a foto como era. Crie outros fundos no painel e salve.');
  }
  $('btnSeparar').onclick = rcEntrar; $('rcAuto').onclick = rcAuto; $('rcAplicar').onclick = rcAplicar; $('rcCancelar').onclick = rcSair;

  /* ================= painel ================= */
  const SW = Cor.PALETA.filter((p) => p.hex);
  $('swatches').innerHTML = SW.map((p) => `<button type="button" title="${p.nome}" data-c="${p.hex}" style="background:${p.hex}"></button>`).join('');
  $('swatches').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cor = b.dataset.c; $('corLivre').value = cor; marcaCor(); if (view !== 'cor') setView('cor'); else render(); };
  $('corLivre').oninput = (e) => { cor = e.target.value; marcaCor(); if (view !== 'cor') setView('cor'); else render(); };
  const marcaCor = () => [...$('swatches').children].forEach((b) => b.classList.toggle('on', b.dataset.c === cor));
  marcaCor();
  function setView(v) { view = v; [...$('views').children].forEach((b) => b.classList.toggle('on', b.dataset.v === v)); render(); }
  $('views').onclick = (e) => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); };
  $('alcance').oninput = (e) => { $('alcanceV').textContent = e.target.value + ' px'; };
  $('suav').oninput = (e) => { $('suavV').textContent = e.target.value; };
  $('alcance').onchange = $('suav').onchange = () => refinar();
  $('btnAuto').onclick = auto;
  $('clrPts').onclick = () => { E.manPts = []; refazerPontos(); };
  $('clrBrush').onclick = () => { E.addL = new Uint8Array(E.W * E.H); E.delL = new Uint8Array(E.W * E.H); E.dirty = true; compor(); push(); render(); painel(); };
  $('sugs').onclick = (e) => {
    const b = e.target.closest('button[data-s]'); if (!b) return; const i = +b.dataset.s, s = E.sugs[i];
    E.sugs = E.sugs.filter((_, k) => k !== i);
    if (b.dataset.a === 'inc') { E.manPts.push([s.x, s.y, 1, novoGrupo()]); refazerPontos(); } else { painel(); overlay(); }
  };
  function mostrarRelatorio() {
    const r = $('report');
    if (!E.key || !E.alpha.some((v) => v > 127)) { r.hidden = false; r.innerHTML = E.key ? 'Sem máscara ainda. Clique em <b>Reconhecer produto</b>.' : ''; return; }
    if (!E.review) E.review = O.review(Uint8Array.from(E.alpha, (v) => v > 127 ? 1 : 0), fabDe(), E.W, E.H);
    const f = E.review.faltando * 100, s = E.review.sobrando * 100, q = f + s < 1.5 ? ['ok', 'Ótima'] : f + s < 4 ? ['wa', 'Boa — confira as áreas marcadas'] : ['bd', 'Precisa de revisão'];
    const ori = { site: 'máscara atual do site', rascunho: 'rascunho salvo', ia: 'criada pela IA', nenhuma: '' }[E.origem];
    r.hidden = false;
    r.innerHTML = `<span class="q ${q[0]}">${q[1]}</span> · ${ori}<br>Tecido possivelmente de fora: <b>${f.toFixed(1)}%</b> · Possível vazamento: <b>${s.toFixed(1)}%</b><br><small>Veja em “Dúvidas da IA”: amarelo = pode faltar, vermelho = pode estar sobrando.</small>`;
  }
  function painel() {
    const s = E.sc; if (!s) return;
    $('scName').textContent = s.nome; $('scMeta').textContent = `${TIPOS[s.tipo] || ''}${s.kind === 'g' ? ' · cena ' + p2(s.isNew ? s.id : s.id) : ' · ' + s.id}${s.isNew ? ' · novo' : ''}${s.deleted ? ' · marcado para excluir' : ''}`;
    $('fNome').value = s.nome; $('fTipo').value = s.tipo === 'caneca' ? 'masculina' : s.tipo;
    $('fTipo').closest('label').hidden = s.kind === 'c';
    $('btnSeparar').disabled = (s.kind === 'g' && !!E.recorte) || !!s.nativaSemFundo;
    $('btnSeparar').textContent = s.kind === 'c' && E.mugRecorte ? '✂ Ajustar recorte do fundo' : '✂ Separar do fundo';
    $('fTipo').disabled = s.kind === 'c'; $('btnTroca').disabled = s.kind === 'c'; $('btnDel').textContent = s.deleted ? 'Restaurar cenário' : 'Excluir cenário'; $('btnDel').disabled = s.kind === 'c' && !s.isNew;
    document.querySelector('.tools [data-t="zona"] span').textContent = s.kind === 'c' ? 'Área da arte' : 'Área da estampa';
    painelCanecas();
    $('zonaInfo').textContent = s.kind === 'c' ? (E.mugs.length ? `Área da arte: ${E.mugs.length} caneca(s) marcada(s)${E.mugsMudou ? ' (alterada)' : ''}. Ajuste no cartão “Área da arte nas canecas”.` : 'Ainda sem área da arte: ela é calculada sozinha depois da máscara (ou use “Recalcular com IA”).') + (s.isNew ? ` Tema na vitrine: ${TEMAS[s.tema] || s.tema || '—'}.` : '') : E.zona ? `Área da estampa: ${E.zona.map((v) => Math.round(v * 100) + '%').join(' · ')}. Use a ferramenta ▭ para redesenhar.` : 'Sem área da estampa ainda: ela é criada sozinha com a máscara (ou desenhe com ▭).';
    $('sugs').innerHTML = E.sugs.map((x, i) => `<div class="sug"><b>${i + 1}</b><span>Área branca que pode ser do produto (${x.motivo}).</span><button type="button" data-s="${i}" data-a="inc">Incluir</button><button type="button" data-s="${i}" data-a="ign">Ignorar</button></div>`).join('');
    $('btnSalvar').disabled = !E.dirty; $('btnDesc').disabled = !s.draft && !E.dirty; painelFundo();
    E.alphaVer = (E.alphaVer || 0) + 1; corCache = null;
    if (E.samPronto || $('report').innerHTML.indexOf('spin') < 0) mostrarRelatorio();
  }
  $('fNome').oninput = () => { E.sc.nome = $('fNome').value; E.dirty = true; $('btnSalvar').disabled = false; };
  $('fTipo').onchange = () => { E.sc.tipo = $('fTipo').value; E.dirty = true; $('btnSalvar').disabled = false; };

  /* ================= salvar / descartar / excluir ================= */
  const canvasBlob = (c, type, q) => new Promise((ok) => c.toBlob(ok, type, q));
  async function maskBlob() { const c = document.createElement('canvas'); c.width = E.W; c.height = E.H; const g = c.getContext('2d'), id = g.createImageData(E.W, E.H); for (let i = 0; i < E.W * E.H; i++) { const j = i * 4; id.data[j] = id.data[j + 1] = id.data[j + 2] = E.alpha[i]; id.data[j + 3] = 255; } g.putImageData(id, 0, 0); return canvasBlob(c, 'image/webp', .96); }
  $('btnSalvar').onclick = async () => {
    if (!E.key) return;
    if (!E.alpha.some((v) => v > 127)) { toast('A máscara está vazia. Crie a máscara antes de salvar.', true); return; }
    if (E.sc.kind === 'g' && !E.zona) { toast('Desenhe a área da estampa (ferramenta ▭) antes de salvar.', true); return; }
    if (E.sc.kind === 'c' && !(E.mugs && E.mugs.length)) { toast('Marque a área da arte (Recalcular com IA ou + Caneca) antes de salvar.', true); return; }
    busy(true, 'Salvando…');
    const s = E.sc, rec = { ...(s.draft || {}), pendente: true, key: s.key, kind: s.kind, id: s.id, nome: s.nome, tipo: s.tipo, isNew: !!s.isNew, deleted: !!s.deleted, manPts: E.manPts, maskBlob: await maskBlob() };
    if (s.kind === 'g') Object.assign(rec, { zona: E.zona }, calibrar());
    if (s.kind === 'c') partes();
    if (s.kind === 'c' && (E.mugsMudou || s.isNew || (s.draft && s.draft.mugs))) { rec.mugs = JSON.parse(JSON.stringify(E.mugs.map(arred))); E.mugsMudou = false; }
    if (s.kind === 'c') Object.assign(rec, { W: E.W, H: E.H });
    if (s.kind === 'c' && E.mugRecorte && E.mugRecMudou) {   // caneca separada do fundo: PNG com transparência, mesmo tamanho da foto
      const c = document.createElement('canvas'); c.width = E.W; c.height = E.H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(E.img, 0, 0);
      const id = g.getImageData(0, 0, E.W, E.H); for (let i = 0; i < E.W * E.H; i++) id.data[i * 4 + 3] = E.mugRecorte[i]; g.putImageData(id, 0, 0);
      Object.assign(rec, { recorteCaneca: true, mugCutBlob: await canvasBlob(c, 'image/png') }); E.mugRecMudou = false;
    }
    if (E.recorte) {                                           // foto principal = recorte + 1º fundo; recorte e fundos ficam guardados para reeditar
      const fc = fotoCom(E.fundos[0]), im = await canvasBlob(fc, 'image/webp', .92), t = document.createElement('canvas'); t.width = t.height = 360; const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(fc, 0, 0, 360, 360);
      E.imageBlob = im; E.thumbBlob = await canvasBlob(t, 'image/webp', .85);
      if (E.cutMudou || (!E.recorte.cutBlob && s.isNew)) E.recorte.cutBlob = await canvasBlob(E.recorte.cut, 'image/png');
      E.cutMudou = false;
      Object.assign(rec, { cutOrigBlob: E.cutOrigBlob || rec.cutOrigBlob || null, modelo: E.modelo, recorte: true, cutBlob: E.recorte.cutBlob || null, fundos: E.fundos.map(({ _im, ...f }) => ({ ...f, img: !!_im })) });
    } else Object.assign(rec, { recorte: false, cutBlob: null, fundos: null });
    if (E.imageBlob) Object.assign(rec, { imageBlob: E.imageBlob, thumbBlob: E.thumbBlob, imgVer: E.ver });
    await Store.put(rec); drafts.set(s.key, rec); E.dirty = false; E.origem = 'rascunho'; contarPendentes();
    E.sc = scene(s.key); busy(false); painel(); renderList(); toast('Cenário salvo ✓ Clique em “Publicar no site” quando quiser enviar.');
  };
  $('btnDesc').onclick = async () => {
    const s = E.sc; if (!s) return;
    if (!confirm(s.isNew ? 'Apagar este cenário novo?' : 'Descartar as alterações e voltar à versão do site?')) return;
    if (s.draft) { await Store.del(s.key); drafts.delete(s.key); contarPendentes(); }
    if (s.isNew) { E.key = null; $('board').style.display = 'none'; $('empty').style.display = ''; renderList(); return; }
    await abrir(s.key);
  };
  $('btnDel').onclick = async () => {
    const s = E.sc; if (!s) return;
    if (s.isNew) { $('btnDesc').onclick(); return; }
    if (s.kind !== 'g') return;
    const rec = { ...(s.draft || { key: s.key, kind: 'g', id: s.id, nome: s.nome, tipo: s.tipo }), deleted: !s.deleted, pendente: true };
    if (!rec.deleted && !rec.maskBlob && !rec.imageBlob) { await Store.del(s.key); drafts.delete(s.key); } else { await Store.put(rec); drafts.set(s.key, rec); }
    E.sc = scene(s.key); painel(); renderList(); contarPendentes(); toast(rec.deleted ? 'Marcado para excluir (vale na próxima publicação)' : 'Cenário restaurado');
  };

  /* ================= pacote de alterações (usado pelo ZIP e pela publicação) ================= */
  /* pendente = salvo e ainda não publicado. Os já publicados continuam valendo para montar a lista de cenários
     (até o site refletir a mudança), mas os arquivos deles não são reenviados. */
  const pendentes = () => [...drafts.values()].filter((d) => d.pendente !== false);
  function montarPacote() {
    const ds = [...drafts.values()], pend = pendentes(), files = [], leia = [], del = [], V = Date.now(); let mudouLista = false, mudouCanecas = false;
    const baseDe = (id) => CENARIOS.find((c) => c.id === id) || null;
    const fundosArq = (id, fs) => (fs || []).filter((f) => f.img).map((f) => `assets/fundos/cena-${p2(id)}-${f.id}.webp`);
    for (const d of pend) {
      if (d.kind === 'c') {
        if (d.isNew && d.deleted) continue;
        if (d.isNew && d.imageBlob) { files.push({ name: `assets/canecas/${d.id}.${d.cutoutNova ? 'png' : 'webp'}`, data: d.imageBlob }); if (d.thumbBlob) files.push({ name: `assets/canecas/thumbs/${d.id}.webp`, data: d.thumbBlob }); }
        if (d.maskBlob) files.push({ name: `assets/canecas/mascaras/${d.id}.webp`, data: d.maskBlob });
        if (d.recorteCaneca && d.mugCutBlob) files.push({ name: `assets/canecas/recortes/${d.id}.png`, data: d.mugCutBlob });
        leia.push(`${d.isNew ? 'NOVA ' : ''}caneca "${d.nome}"${d.recorteCaneca ? ' (separada do fundo)' : ''}${d.mugs && !d.isNew ? ' (área da arte ajustada)' : ''}`); mudouCanecas = true; continue;
      }
      const n = p2(d.id), b = baseDe(d.id), bFundos = b && b.recorte ? fundosArq(d.id, b.fundos) : [];
      if (d.deleted) { if (!d.isNew) { del.push(`assets/cena-${n}.webp`, `assets/thumbs/cena-${n}.webp`, `assets/mascaras/cena-${n}.webp`, `assets/recortes/cena-${n}.png`, ...bFundos); leia.push(`EXCLUÍDO cena ${n} · ${d.nome}`); mudouLista = true; } continue; }
      if (d.maskBlob) files.push({ name: `assets/mascaras/cena-${n}.webp`, data: d.maskBlob });
      if (d.imageBlob) { files.push({ name: `assets/cena-${n}.webp`, data: d.imageBlob }); if (d.thumbBlob) files.push({ name: `assets/thumbs/cena-${n}.webp`, data: d.thumbBlob }); }
      if (d.recorte) {
        if (d.cutBlob) files.push({ name: `assets/recortes/cena-${n}.png`, data: d.cutBlob });
        for (const f of d.fundos || []) if (f.img && f.bgBlob) files.push({ name: `assets/fundos/cena-${n}-${f.id}.webp`, data: f.bgBlob });
        const agora = fundosArq(d.id, d.fundos); del.push(...bFundos.filter((p) => !agora.includes(p)));
      } else if (b && b.recorte) del.push(`assets/recortes/cena-${n}.png`, ...bFundos);
      leia.push(`${d.isNew ? 'NOVO' : 'cena'} ${n} · ${d.nome}${d.recorte ? ` (recorte com ${(d.fundos || []).length} fundo(s))` : ''}`); mudouLista = true;
    }
    if (mudouLista) {
      const ent = (c, d) => {
        const e = { ...c, nome: d.nome, tipo: d.tipo, zona: d.zona || c.zona, ref: d.ref ?? c.ref, dobra: d.dobra ?? c.dobra, escuro: d.escuro ?? c.escuro, v: d.pendente === false ? (d.v || c.v) : V };
        if (d.recorte === true) { e.recorte = true; e.fundos = (d.fundos || []).map((f) => ({ id: f.id, nome: f.nome, ...(f.transparente ? { transparente: true } : { cor: f.cor, img: !!f.img, ...(f.bw ? { bx: f.bx, by: f.by, bw: f.bw } : { escala: f.escala || 1, px: f.px || 0, py: f.py || 0 }), desfoque: f.desfoque, ...(f.luz ? { luz: f.luz } : {}), ...(f.aj ? { aj: f.aj } : {}) }), sombra: f.sombra })); }
        else if (d.recorte === false) { delete e.recorte; delete e.fundos; }
        return e;
      };
      const lista = CENARIOS.map((c) => { const d = drafts.get('g:' + c.id); if (!d) return c; if (d.deleted) return null; return ent(c, d); }).filter(Boolean);
      for (const d of ds.filter((d) => d.isNew && !d.deleted && !CENARIOS.some((c) => c.id === d.id)).sort((a, b) => a.id - b.id)) lista.push(ent({ id: d.id }, d));
      files.push({ name: 'data/cenarios.js', data: 'const CENARIOS=' + JSON.stringify(lista) + ';' });
    }
    if (mudouCanecas) {                                        // ajustes das canecas (sem mexer no canecas.js original)
      const cp = (o) => JSON.parse(JSON.stringify(o));
      const aj = cp(typeof CANECAS_AJUSTES !== 'undefined' ? CANECAS_AJUSTES : {});
      const novas = cp(typeof CANECAS_NOVAS !== 'undefined' ? CANECAS_NOVAS : {}), novasMeta = cp(typeof CANECAS_NOVAS_META !== 'undefined' ? CANECAS_NOVAS_META : {});
      let ordem = Math.max(0, ...Object.values(CANECAS_META).map((m) => m.order || 0), ...Object.values(novasMeta).map((m) => m.order || 0));
      for (const d of ds.filter((d) => d.kind === 'c')) {
        const pend1 = d.pendente !== false, ver = pend1 ? V : (d.v || (aj[d.id] && aj[d.id].v) || (novas[d.id] && novas[d.id].v) || V), cur = aj[d.id] || {};
        if (d.isNew) {                                         // cenário novo: entra no site junto com os do canecas.js
          if (d.deleted || !d.mugs || !d.mugs.length) continue;
          const foto = `assets/canecas/${d.id}.${d.cutoutNova ? 'png' : 'webp'}`;
          novas[d.id] = { name: d.nome, width: d.W || 1254, height: d.H || 1254, mugs: d.mugs, src: d.recorteCaneca ? `assets/canecas/recortes/${d.id}.png` : foto, ...(d.cutoutNova || d.recorteCaneca ? { cutout: true } : {}), ...(d.recorteCaneca ? { fundoOriginal: foto } : {}), mask: `assets/canecas/mascaras/${d.id}.webp`, v: ver };
          novasMeta[d.id] = { theme: d.tema || 'livre', order: (novasMeta[d.id] && novasMeta[d.id].order) || ++ordem, thumb: `assets/canecas/thumbs/${d.id}.webp` };
          continue;
        }
        const base = CANECAS_SCENES[d.id] || {}, a = { ...cur, v: ver };
        if (d.recorteCaneca) Object.assign(a, { src: `assets/canecas/recortes/${d.id}.png`, cutout: true, fundoOriginal: cur.fundoOriginal || base.fundoOriginal || base.src, mask: `assets/canecas/mascaras/${d.id}.webp` });
        if (d.mugs) a.mugs = d.mugs;
        if (d.nome && d.nome !== (cur.name || base.name)) a.name = d.nome;
        aj[d.id] = a;
      }
      files.push({ name: 'data/canecas-ajustes.js', data: `/* Ajustes de cenários de caneca feitos pelo admin (gerado automaticamente — não precisa editar à mão).
   CANECAS_NOVAS: cenários criados no admin. CANECAS_AJUSTES: mudanças nos cenários existentes
   (área da arte "mugs", cena separada do fundo → src aponta para o recorte PNG e fundoOriginal guarda a foto original). */
const CANECAS_NOVAS=${JSON.stringify(novas)};
const CANECAS_NOVAS_META=${JSON.stringify(novasMeta)};
Object.assign(CANECAS_SCENES,CANECAS_NOVAS);Object.assign(CANECAS_META,CANECAS_NOVAS_META);
const CANECAS_AJUSTES=${JSON.stringify(aj)};
for(const k in CANECAS_AJUSTES)if(CANECAS_SCENES[k])Object.assign(CANECAS_SCENES[k],CANECAS_AJUSTES[k]);
` });
    }
    if (vitPend) {                                             // ordem / ocultas / premium mudaram: publica data/vitrine.js
      files.push({ name: 'data/vitrine.js', data: arquivoVitrine() });
      leia.push('vitrine: ' + Object.keys(vitPend).map((k) => ({ ordem: 'ordem das miniaturas', ocultas: 'cenas ocultas', pro: 'cenas PRO', premium: 'níveis PRO/Premium' }[k])).filter(Boolean).join(', '));
    }
    if (window.PlanosAdmin && PlanosAdmin.pendente()) { files.push(PlanosAdmin.arquivo()); leia.push(PlanosAdmin.resumo()); }
    return { files, del, leia, pend, V };
  }
  function contarPendentes() { const n = pendentes().length + (vitPend ? 1 : 0) + (window.PlanosAdmin && PlanosAdmin.pendente() ? 1 : 0); $('pubCnt').hidden = !n; $('pubCnt').textContent = n; }
  window.adminContarPendentes = contarPendentes;

  $('btnExport').onclick = async () => {
    const { files, del, leia } = montarPacote(); if (!files.length && !del.length) { toast('Nada pendente para exportar.'); return; }
    busy(true, 'Montando o pacote…');
    try {
      const txt = `ALTERAÇÕES DE CENÁRIOS — ${new Date().toLocaleString('pt-BR')}\n\nCOMO PUBLICAR MANUALMENTE (o botão "Publicar no site" faz tudo isto sozinho)\n1) Descompacte este ZIP.\n2) No GitHub (repositório Mockup-2D), envie as pastas mantendo a mesma estrutura (assets/, data/): os arquivos com o mesmo nome são substituídos.\n${del.length ? '3) APAGUE do repositório estes arquivos (cenários excluídos):\n   ' + del.join('\n   ') + '\n' : ''}\nO QUE MUDOU\n - ${leia.join('\n - ')}\n`;
      const z = await Zip.build(files.concat([{ name: 'LEIA-ALTERACOES.txt', data: txt }])), a = document.createElement('a'); a.href = URL.createObjectURL(z); a.download = `cenarios-alterados-${new Date().toISOString().slice(0, 10)}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(`ZIP pronto: ${files.length} arquivo(s) ✓`);
    } catch (e) { toast('Falha ao exportar: ' + e.message, true); }
    busy(false);
  };

  /* ================= publicar direto no GitHub ================= */
  function abrirGH(msg) { $('ghRepo').textContent = `${C.github.owner}/${C.github.repo}`; $('ghToken').value = ''; $('ghStatus').textContent = msg || (GH.token() ? 'Conectado. Cole um token novo só se quiser trocar.' : ''); $('ghSair').hidden = !GH.token(); $('ghModal').hidden = false; setTimeout(() => $('ghToken').focus(), 50); }
  $('ghFechar').onclick = () => { $('ghModal').hidden = true; };
  $('ghModal').onclick = (e) => { if (e.target === $('ghModal')) $('ghModal').hidden = true; };
  $('ghSair').onclick = () => { GH.setToken(''); $('ghModal').hidden = true; toast('Desconectado do GitHub neste navegador.'); };
  $('ghSalvar').onclick = async () => {
    const t = $('ghToken').value.trim(); if (!t) { $('ghStatus').textContent = 'Cole o token.'; return; }
    $('ghSalvar').disabled = true; $('ghStatus').textContent = 'Testando…';
    try { const nome = await GH.testar(t); GH.setToken(t, $('ghLembrar').checked); $('ghModal').hidden = true; toast(`Conectado a ${nome} ✓`); if (publicarDepois) { publicarDepois = false; $('btnPub').onclick(); } }
    catch (e) { $('ghStatus').textContent = '❌ ' + e.message; }
    $('ghSalvar').disabled = false;
  };
  let publicarDepois = false;
  $('btnPub').onclick = async () => {
    if (E.dirty && !confirm('O cenário aberto tem alterações NÃO salvas, que não serão publicadas. Publicar o que já foi salvo?')) return;
    const { files, del, leia, pend, V } = montarPacote();
    if (!files.length && !del.length) { toast('Nada pendente para publicar. Salve um cenário primeiro.'); return; }
    if (!GH.token()) { publicarDepois = true; abrirGH(); return; }
    if (!confirm(`Publicar no site agora?\n\n• ${leia.join('\n• ')}\n\n${files.length} arquivo(s) enviados${del.length ? ', ' + del.length + ' apagado(s)' : ''}. O site atualiza em 1 a 3 minutos.`)) return;
    busy(true, 'Publicando…', 0);
    try {
      const msg = `Cenários atualizados pelo admin: ${leia.slice(0, 6).join('; ')}${leia.length > 6 ? ` (+${leia.length - 6})` : ''}`;
      const c = await GH.publicar(files, del, msg, (m, p) => busy(true, m, p));
      const agora = Date.now();
      for (const d of pend) { const rec = { ...d, pendente: false, publicadoEm: agora, commit: c.sha, v: V }; await Store.put(rec); drafts.set(d.key, rec); }
      if (window.PlanosAdmin && PlanosAdmin.pendente()) PlanosAdmin.publicado();
      if (vitPend) { Object.assign(VPUB, vitPend); vitPend = null; try { localStorage.removeItem(VIT_KEY); } catch (e) { /* ok */ } }
      if (E.key && drafts.has(E.key)) E.sc = scene(E.key);
      renderList(); contarPendentes(); busy(false);
      toast('Publicado ✓ O site atualiza em 1 a 3 minutos (use Ctrl+F5 para ver).');
    } catch (e) {
      busy(false);
      if (e.status === 401 || e.status === 403 || e.status === 404) { publicarDepois = true; abrirGH('❌ ' + e.message + ' Gere um token novo seguindo os passos.'); }
      else toast('Falha ao publicar: ' + e.message + ' Nada foi alterado no site; tente de novo.', true);
    }
  };

  /* ================= novo cenário / substituir imagem ================= */
  let modo = 'novo';
  const tiposOpt = Object.entries(IA.PRODUTOS).map(([k, v]) => `<option value="${k}">${v.nome}</option>`).join('');
  $('gTipo').innerHTML = tiposOpt; $('upTipo').innerHTML = tiposOpt;
  $('mTema').innerHTML = Object.entries(TEMAS).map(([k, v]) => `<option value="${k}"${k === 'casa' ? ' selected' : ''}>${v}</option>`).join('');
  const tipoAtual = () => (document.querySelector('.tabs .on').dataset.m === 'up' ? $('upTipo') : $('gTipo')).value;
  const mostraTema = () => { $('temaW').hidden = !(modo === 'novo' && IA.ehCaneca(tipoAtual())); };
  function abrirModal(m) {
    modo = m; $('mTit').textContent = m === 'novo' ? 'Novo cenário' : 'Substituir a imagem deste cenário';
    [...$('gTipo').options, ...$('upTipo').options].forEach((o) => { o.hidden = m !== 'novo' && IA.ehCaneca(o.value); });
    $('upTipoW').hidden = m !== 'novo'; if (m !== 'novo' && E.sc) { $('gTipo').value = E.sc.tipo; }
    $('modal').hidden = false; $('gOpts').innerHTML = ''; $('gStatus').textContent = '';
    if (!$('gTexto').value) $('gTexto').value = IA.promptPadrao($('gTipo').value, '');
    mostraTema();
  }
  $('btnNovo').onclick = () => abrirModal('novo');
  $('btnTroca').onclick = () => abrirModal('troca');
  $('mFechar').onclick = () => { $('modal').hidden = true; };
  $('modal').onclick = (e) => { if (e.target === $('modal')) $('modal').hidden = true; };
  document.querySelector('.tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; [...b.parentElement.children].forEach((x) => x.classList.toggle('on', x === b)); document.querySelectorAll('.m-body').forEach((p) => { p.hidden = p.dataset.p !== b.dataset.m; }); mostraTema(); };
  $('gTipo').onchange = () => {
    const ant = $('upTipo').value; $('upTipo').value = $('gTipo').value; mostraTema();
    if (!$('gTexto').value.trim() || $('gTexto').value === IA.promptPadrao(ant, $('gIdeia').value.trim()) || $('gTexto').value === IA.promptPadrao(ant, '')) $('gTexto').value = IA.promptPadrao($('gTipo').value, $('gIdeia').value.trim());
  };
  $('upTipo').onchange = () => { $('gTipo').value = $('upTipo').value; mostraTema(); };
  $('gPrompt').onclick = async () => {
    $('gStatus').textContent = 'A IA está escrevendo o prompt…'; $('gPrompt').disabled = true;
    try { $('gTexto').value = await IA.criarPrompt($('gTipo').value, $('gIdeia').value.trim()); $('gStatus').textContent = 'Prompt pronto. Revise se quiser e gere as imagens.'; }
    catch (e) { $('gTexto').value = IA.promptPadrao($('gTipo').value, $('gIdeia').value.trim()); $('gStatus').textContent = 'IA de texto indisponível; usei o prompt padrão. (' + e.message + ')'; }
    $('gPrompt').disabled = false;
  };
  $('gCopiar').onclick = () => { navigator.clipboard.writeText($('gTexto').value).then(() => toast('Prompt copiado')); };
  $('gGerar').onclick = async () => {
    let prompt = $('gTexto').value.trim(); if (!prompt) prompt = $('gTexto').value = IA.promptPadrao($('gTipo').value, $('gIdeia').value.trim());
    const n = +$('gN').value; $('gGerar').disabled = true; $('gStatus').textContent = `Gerando ${n} imagem(ns)… (10 a 40 s)`;
    $('gOpts').innerHTML = Array.from({ length: n }, (_, i) => `<div class="opt" id="op${i}"><div class="spin"></div></div>`).join('');
    let ok = 0;
    await IA.gerar(prompt, n, (i, b, e) => {
      const el = $('op' + i); if (!el) return;
      if (!b) { el.innerHTML = `<span>Falhou: ${(e && e.message || '').slice(0, 80)}</span>`; return; }
      ok++; const u = URL.createObjectURL(b); el.innerHTML = `<img src="${u}" alt="Opção ${i + 1}"><button class="btn primary use" type="button">Usar esta</button>`;
      el.querySelector('.use').onclick = () => usarImagem(b, $('gTipo').value);
    });
    $('gStatus').textContent = ok ? 'Escolha uma opção. Dica: prefira a que mostra o produto inteiro, sem nada na frente.' : 'Nenhuma imagem foi gerada.'; $('gGerar').disabled = false;
  };
  const drop = $('drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) usarImagem(f, $('upTipo').value); };
  $('upFile').onchange = (e) => { const f = e.target.files[0]; if (f) usarImagem(f, $('upTipo').value); e.target.value = ''; };

  /* toda foto vira quadrado 1254x1254 (padrão dos cenários) + miniatura 360.
     Foto com fundo transparente vira RECORTE: entra inteira (sem cortar) e o fundo é escolhido no editor. */
  async function usarImagem(blob, tipo) {
    $('modal').hidden = true; busy(true, 'Preparando a imagem…');
    try {
      const img = await loadImg(URL.createObjectURL(blob)), S = 1254, iw = img.naturalWidth, ih = img.naturalHeight;
      // transparência? (mais de 3% de pixels transparentes)
      const pc = document.createElement('canvas'), ps = Math.min(1, 256 / Math.max(iw, ih)); pc.width = Math.max(1, Math.round(iw * ps)); pc.height = Math.max(1, Math.round(ih * ps));
      const pg = pc.getContext('2d', { willReadFrequently: true }); pg.drawImage(img, 0, 0, pc.width, pc.height);
      const pd = pg.getImageData(0, 0, pc.width, pc.height).data; let tr = 0; for (let i = 3; i < pd.length; i += 4) if (pd[i] < 200) tr++;
      const recorte = tr / (pd.length / 4) > .03;
      const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
      let orig = null, origBlob = null, modelo = null;
      if (recorte) {
        // original da modelo: só a parte visível (sem margens transparentes), até 2508 px; depois é encaixada no quadro
        const fc = document.createElement('canvas'); fc.width = iw; fc.height = ih; const fg = fc.getContext('2d', { willReadFrequently: true }); fg.drawImage(img, 0, 0);
        const fd = fg.getImageData(0, 0, iw, ih).data; let x0 = iw, y0 = ih, x1 = -1, y1 = -1;
        for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) if (fd[(y * iw + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < x0) { x0 = 0; y0 = 0; x1 = iw - 1; y1 = ih - 1; }
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1, q = Math.min(1, 2508 / Math.max(cw, ch));
        orig = document.createElement('canvas'); orig.width = Math.round(cw * q); orig.height = Math.round(ch * q);
        const og = orig.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(fc, x0, y0, cw, ch, 0, 0, orig.width, orig.height);
        origBlob = await canvasBlob(orig, 'image/png');
        const k = Math.min(S * .94 / orig.width, S * .94 / orig.height), w = orig.width * k, h = orig.height * k;
        modelo = { x: Math.round((S - w) / 2), y: Math.round(S - h - S * .03), w: Math.round(w) };
        g.drawImage(orig, modelo.x, modelo.y, modelo.w, modelo.w * orig.height / orig.width);
      } else { const m = Math.min(iw, ih); g.drawImage(img, (iw - m) / 2, (ih - m) / 2, m, m, 0, 0, S, S); }
      const ver = 'v' + Date.now(), cutBlob = recorte ? await canvasBlob(c, 'image/png') : null;
      const imageBlob = recorte ? null : await canvasBlob(c, 'image/webp', .92);
      let thumbBlob = null; if (!recorte) { const t = document.createElement('canvas'); t.width = t.height = 360; const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(c, 0, 0, 360, 360); thumbBlob = await canvasBlob(t, 'image/webp', .85); }
      if (modo === 'novo' && IA.ehCaneca(tipo)) {               // cenário novo de caneca(s)
        const id = 'caneca-' + Date.now().toString(36), key = 'c:' + id, tema = $('mTema').value;
        const rec = { key, kind: 'c', id, isNew: true, pendente: true, tipo: 'caneca', qtd: IA.PRODUTOS[tipo].caneca, tema, nome: `${TEMAS[tema] || 'Caneca'} · cenário novo`, imgVer: ver, manPts: [], mugs: null, W: S, H: S };
        if (recorte) {
          const t = document.createElement('canvas'); t.width = t.height = 360; const tg = t.getContext('2d'); tg.fillStyle = '#d9d2cb'; tg.fillRect(0, 0, 360, 360); tg.drawImage(c, 0, 0, 360, 360);
          Object.assign(rec, { cutoutNova: true, nativaSemFundo: true, imageBlob: cutBlob, thumbBlob: await canvasBlob(t, 'image/webp', .85) });
        } else Object.assign(rec, { imageBlob, thumbBlob });
        await Store.put(rec); drafts.set(key, rec); filtro = 'nov'; [...$('filtros').children].forEach((x) => x.classList.toggle('on', x.dataset.f === 'nov')); renderList(); await abrir(key);
        E.dirty = true; $('btnSalvar').disabled = false;
      } else if (modo === 'novo') {
        const id = nextId(), key = 'n:' + id, rec = { key, kind: 'g', id, isNew: true, pendente: true, tipo, nome: `${IA.PRODUTOS[tipo].nome} · Cenário ${p2(id)}`, imgVer: ver, manPts: [] };
        if (recorte) Object.assign(rec, { recorte: true, cutBlob, cutOrigBlob: origBlob, modelo, fundos: [fundoPadrao(1)] }); else Object.assign(rec, { imageBlob, thumbBlob });
        if (recorte) { const t = document.createElement('canvas'); t.width = t.height = 360; const tg = t.getContext('2d'); tg.fillStyle = '#d9d2cb'; tg.fillRect(0, 0, 360, 360); tg.drawImage(c, 0, 0, 360, 360); rec.thumbBlob = await canvasBlob(t, 'image/webp', .85); }
        await Store.put(rec); drafts.set(key, rec); renderList(); await abrir(key);
        E.dirty = true; $('btnSalvar').disabled = false;
      } else {
        // substituir: a imagem antiga sai por completo (nada fica por baixo)
        const W = E.W, H = E.H, nc = document.createElement('canvas'); nc.width = W; nc.height = H; const ng = nc.getContext('2d', { willReadFrequently: true }); ng.drawImage(c, 0, 0, W, H);
        Object.assign(E, { img: document.createElement('canvas'), ver, zona: null, auto: null, sam: null, fab: null, autoPts: [], manPts: [], sugs: [], recorte: null, fundos: null, imageBlob, thumbBlob });
        E.img.width = W; E.img.height = H;
        if (recorte) { Object.assign(E, { cutOrig: orig, cutOrigBlob: origBlob, modelo, cutMudou: false }); prepararRecorte(nc, cutBlob, [fundoPadrao(1)]); }
        else { Object.assign(E, { cutOrig: null, cutOrigBlob: null, modelo: null }); E.img.getContext('2d', { willReadFrequently: true }).drawImage(nc, 0, 0); E.D = E.img.getContext('2d').getImageData(0, 0, W, H).data; }
        E.dirty = true; E.addL = new Uint8Array(W * H); E.delL = new Uint8Array(W * H); corCache = null; compor(); push(); painel(); render(); prepararIA();
      }
      E.autoQuandoPronto = true; busy(false);
      toast(modo === 'novo' && IA.ehCaneca(tipo) ? 'Imagem pronta. A IA vai criar a máscara e calcular a área da arte sozinha assim que terminar de ler a foto.' : recorte ? 'Imagem recortada recebida: a máscara fica limitada ao recorte. Escolha o fundo no painel “Fundo do cenário”.' : 'Imagem pronta. A máscara será criada assim que a IA terminar de ler a foto.');
      if (E.samPronto) { E.autoQuandoPronto = false; auto(); }
    } catch (e) { busy(false); toast(e.message, true); }
  }

  /* ================= teclado ================= */
  addEventListener('keydown', (e) => {
    const t = e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey;
    if (m && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (m && k === 'y') { e.preventDefault(); redo(); return; }
    if (m && k === 's') { e.preventDefault(); if (!$('btnSalvar').disabled) $('btnSalvar').onclick(); return; }
    if (k === ' ') { espaco = true; $('stage').classList.add('pan'); e.preventDefault(); return; }
    const mc = tool === 'zona' && E.sc && E.sc.kind === 'c' && E.mugs && E.mugs[E.mugSel];
    if (mc && mc.env && E.noSel && /^[tb]\d/.test(E.noSel)) {
      const L = mc.env[E.noSel[0] === 't' ? 'top' : 'bot'], i = +E.noSel.slice(1), p = L[i], st = e.shiftKey ? 10 : 1;
      if (p && (k === 'delete' || k === 'backspace')) { e.preventDefault(); if (L.length > 2) { guardaCanecas(); L.splice(i, 1); E.noSel = null; E.mugsMudou = E.dirty = true; painel(); render(); } return; }
      const mv = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k];
      if (p && mv) { e.preventDefault(); guardaCanecas(); p[0] += mv[0]; p[1] += mv[1]; E.mugsMudou = E.dirty = true; render(); return; }
    }
    const mapa = { h: 'mao', p: 'pos', n: 'neg', b: 'add', e: 'del', r: 'zona' }; if (mapa[k]) setTool(mapa[k]);
    if (k === '[' || k === ']') { tamPincel(k === ']' ? 1 : -1); return; }
    if (k === '+' || k === '=') zoomEm(1.25); if (k === '-') zoomEm(.8); if (k === '0') fit();
    if (k === '1') setView('over'); if (k === '2') setView('cor'); if (k === '3') setView('duv'); if (k === '4') setView('mask'); if (k === '5') setView('orig');
  });
  addEventListener('keyup', (e) => { if (e.key === ' ') { espaco = false; $('stage').classList.toggle('pan', tool === 'mao'); } });
  addEventListener('beforeunload', (e) => { if (E.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= login e início ================= */
  async function iniciar(quem) {
    $('gate').hidden = true; $('app').hidden = false;
    $('who').textContent = quem || 'Modo local (login desativado)'; $('who').classList.toggle('local', !quem);
    try {
      for (const d of await Store.all()) {
        // publicado há mais de 30 min: o site (e esta página) já mostram a versão nova; o rascunho sai
        if (d.pendente === false && Date.now() - (d.publicadoEm || 0) > 30 * 60e3 && (d.kind !== 'g' || !d.isNew || CENARIOS.some((c) => c.id === d.id))) { await Store.del(d.key); continue; }
        drafts.set(d.key, d);
      }
    } catch (e) { toast('Rascunhos indisponíveis neste navegador', true); }
    contarPendentes();
    $('board').style.display = 'none'; setTool('pos'); renderList();
  }
  const addScript = (src) => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Não carregou ' + src)); document.head.appendChild(s); });
  const ERROS = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'E-mail ou senha incorretos.', 'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'E-mail inválido.', 'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de concluir.', 'auth/cancelled-popup-request': 'A janela do Google foi fechada antes de concluir.',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente de novo.',
    'auth/unauthorized-domain': 'Este endereço ainda não está autorizado no Firebase (Authentication › Settings › Authorized domains).',
    'auth/network-request-failed': 'Sem conexão com o Firebase. Verifique a internet.', 'auth/operation-not-allowed': 'Este tipo de login não está ativado no Firebase.',
  };
  const msgErro = (e) => ERROS[e && e.code] || ('Não foi possível entrar: ' + ((e && e.message) || e));
  const gateMsg = (t, err) => { $('gateMsg').textContent = t; $('gateMsg').classList.toggle('err', !!err); };
  (async () => {
    if (!C.firebase) return iniciar(null);
    $('gate').hidden = false; gateMsg('Verificando o acesso…');
    try {
      await addScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
      await addScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js');
      firebase.initializeApp(C.firebase); const auth = firebase.auth();
      auth.languageCode = 'pt-BR';
      const admins = C.admins.map((x) => x.toLowerCase());
      let negado = '', iniciou = false;
      $('gateBtn').onclick = () => { gateMsg('Abrindo o Google…'); auth.signInWithPopup(new firebase.auth.GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' })).catch((e) => gateMsg(msgErro(e), true)); };
      $('gateForm').onsubmit = (e) => {
        e.preventDefault(); gateMsg('Entrando…'); $('gateEntrar').disabled = true;
        auth.signInWithEmailAndPassword($('gateEmail').value.trim(), $('gateSenha').value).catch((er) => gateMsg(msgErro(er), true)).finally(() => { $('gateEntrar').disabled = false; });
      };
      $('gateEsqueci').onclick = () => {
        const em = $('gateEmail').value.trim(); if (!em) { gateMsg('Digite seu e-mail no campo acima e clique de novo em “Esqueci minha senha”.', true); return; }
        auth.sendPasswordResetEmail(em).then(() => gateMsg('Se esse e-mail tiver conta, chegará um link para criar uma nova senha.')).catch((e) => gateMsg(msgErro(e), true));
      };
      $('btnSair').onclick = () => { if (E.dirty && !confirm('Há alterações não salvas. Sair mesmo assim?')) return; E.dirty = false; auth.signOut().then(() => location.reload()); };
      auth.onAuthStateChanged((u) => {
        if (!u) { $('app').hidden = true; $('gate').hidden = false; gateMsg(negado || 'Entre com a conta de administrador.', !!negado); return; }
        if (!admins.includes((u.email || '').toLowerCase())) { negado = `A conta ${u.email} não tem acesso de administrador.`; $('app').hidden = true; auth.signOut(); return; }
        negado = ''; $('btnSair').hidden = false;
        if (!iniciou) { iniciou = true; iniciar(u.email); } else { $('gate').hidden = true; $('app').hidden = false; }
      });
    } catch (e) { gateMsg('Falha ao carregar o login: ' + e.message + ' Verifique a internet e recarregue a página.', true); }
  })();
})();
