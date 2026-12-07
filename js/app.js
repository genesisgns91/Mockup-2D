'use strict';
/* App: biblioteca unificada (camisetas, ecobags e canecas), arte compartilhada, exportação e projetos */
const THEMES=[
  {id:'natal',label:'Natal',icon:'🎄',tags:'papai noel arvore presente neve lareira'},
  {id:'pascoa',label:'Páscoa',icon:'🐰',tags:'coelho ovos chocolate'},
  {id:'aniversario',label:'Aniversário',icon:'🎂',tags:'festa bolo parabens balao'},
  {id:'anonovo',label:'Ano Novo',icon:'🥂',tags:'reveillon virada champanhe fogos'},
  {id:'amor',label:'Amor e Mães',icon:'💖',tags:'namorados coracao dia das maes mae casamento rosas flores'},
  {id:'halloween',label:'Halloween',icon:'🎃',tags:'abobora morcego bruxa terror'},
  {id:'infantil',label:'Infantil',icon:'🧸',tags:'criancas dia das criancas brinquedo ursinho'},
  {id:'cinema',label:'Cinema',icon:'🎬',tags:'filme pipoca serie'},
  {id:'gamer',label:'Gamer',icon:'🎮',tags:'game games videogame console jogo setup neon pc'},
  {id:'mistico',label:'Zen e Místico',icon:'🧘',tags:'espiritual buda lotus cristais astrologia signos meditacao'},
  {id:'musica',label:'Reggae e Música',icon:'🎵',tags:'reggae rasta violao percussao'},
  {id:'verao',label:'Ar livre e Verão',icon:'🏖️',tags:'praia mar sol jardim natureza varanda'},
  {id:'casa',label:'Casa e Aconchego',icon:'🏡',tags:'sala mesa lareira manta cafe'},
  {id:'escritorio',label:'Escritório',icon:'💼',tags:'trabalho home office mesa agenda'},
  {id:'moda',label:'Moda e Executivo',icon:'👔',tags:'executivo executiva terno blazer social profissional trabalho mulher homem estilo'},
  {id:'livre',label:'Fundo livre',icon:'🎨',tags:'sem fundo recorte transparente mao mãos personalizado cor cena'}
];
const GCATS={
  masculina:{label:'Camisetas masculinas',short:'Masculinas',icon:'👕',tags:'camiseta camisa masculina homem'},
  feminina:{label:'Camisetas femininas',short:'Femininas',icon:'👚',tags:'camiseta camisa feminina mulher'},
  ecobag:{label:'Ecobags',short:'Ecobags',icon:'👜',tags:'sacola bolsa tote ecobag'},
  dupla:{label:'Camisetas em dupla',short:'Duplas',icon:'👫',tags:'camisetas casal dupla'}};
const GROUPS=[...Object.entries(GCATS).map(([id,g])=>({id,...g,kind:'g'})),...THEMES.map(t=>({...t,kind:'m'}))];
const ITEMS={},ORDER=[];
CENARIOS.forEach(c=>{const k='g'+p2(c.id);ITEMS[k]={key:k,kind:'g',id:c.id,cat:c.tipo,name:c.nome,thumb:`assets/thumbs/cena-${p2(c.id)}.webp`};ORDER.push(k);});
Object.keys(CANECAS_META).sort((a,b)=>CANECAS_META[a].order-CANECAS_META[b].order).forEach(k=>{
  ITEMS[k]={key:k,kind:'m',cat:'caneca',theme:CANECAS_META[k].theme,name:CANECAS_SCENES[k].name,thumb:CANECAS_META[k].thumb};ORDER.push(k);});
/* ordem definida no admin (data/vitrine.js): quem não está na lista mantém a ordem padrão, no fim */
if(typeof ORDEM!=='undefined'&&ORDEM.length){const pos=new Map(ORDEM.map((k,i)=>[k,i])),pad=new Map(ORDER.map((k,i)=>[k,i]));ORDER.sort((a,b)=>(pos.has(a)?pos.get(a):1e6+pad.get(a))-(pos.has(b)?pos.get(b):1e6+pad.get(b)));}
/* cenas ocultas no admin (data/vitrine.js): saem da vitrine sem serem apagadas */
if(typeof OCULTAS!=='undefined'&&OCULTAS.length){const oc=new Set(OCULTAS);for(let i=ORDER.length-1;i>=0;i--)if(oc.has(ORDER[i]))ORDER.splice(i,1);}
const PREMIUM_SET=new Set(typeof PREMIUM!=='undefined'?PREMIUM:[]),PRO_SET=new Set(typeof PRO!=='undefined'?PRO:[]);
const nivelDe=k=>PREMIUM_SET.has(k)?2:PRO_SET.has(k)?1:0;   /* 0 livre · 1 PRO · 2 Premium */
const groupOf=k=>{const it=ITEMS[k];return it.kind==='g'?GROUPS.find(g=>g.kind==='g'&&g.id===it.cat):GROUPS.find(g=>g.kind==='m'&&g.id===it.theme);};
const hay=k=>{const g=groupOf(k);return norm(ITEMS[k].name+' '+g.label+' '+(g.tags||'')+(ITEMS[k].kind==='m'?' caneca canecas xicara':''));};

const wrap=$('wrap'),gallery=$('sceneGallery'),searchInput=$('searchInput'),searchBox=$('searchBox');
const pill=$('scenePill'),pillIc=$('pillIc'),pillName=$('pillName'),counter=$('counter'),favBtn=$('favBtn');
let mode='g',active=null,query='',seq=0,filt=store.get('filt','todos'),sub=store.get('sub',null);
const favs=new Set(store.get('favs',[]));
try{JSON.parse(localStorage.favCenas||'[]').forEach(i=>favs.add('g'+p2(i)));localStorage.removeItem('favCenas');}catch(e){}
[...favs].forEach(k=>{if(!ITEMS[k])favs.delete(k);});
const saveFavs=()=>store.set('favs',[...favs]);
saveFavs();

/* ---------- filtros e lista visível ---------- */
function visible(){
  if(query){const q=norm(query).split(/\s+/).filter(Boolean);return ORDER.filter(k=>{const h=hay(k);return q.every(w=>h.includes(w));});}
  if(filt==='favoritos')return ORDER.filter(k=>favs.has(k));
  if(filt==='todos')return ORDER;
  if(filt==='caneca')return ORDER.filter(k=>ITEMS[k].kind==='m'&&(!sub||ITEMS[k].theme===sub));
  return ORDER.filter(k=>ITEMS[k].cat===filt);
}
const navList=()=>{const v=visible();return v.includes(active)?v:ORDER;};
/* ---------- filtro: botão "Filtrar" + painel (produto e tema) + etiqueta do filtro ativo ---------- */
const filtroBtn=$('filtroBtn'),filtroPop=$('filtroPop'),filtroAtivo=$('filtroAtivo'),fpFundo=$('fpFundo');
const PRODS=()=>{const l=[{id:'todos',label:'Todos',icon:'✨'}];
  if(favs.size||filt==='favoritos')l.push({id:'favoritos',label:'Favoritos',icon:'❤️'});
  Object.entries(GCATS).forEach(([id,g])=>l.push({id,label:g.short,icon:g.icon}));l.push({id:'caneca',label:'Canecas',icon:'☕'});return l;};
const cntProd=f=>f==='todos'?ORDER.length:f==='favoritos'?ORDER.filter(k=>favs.has(k)).length:ORDER.filter(k=>ITEMS[k].cat===f).length;
const prodInfo=f=>PRODS().find(p=>p.id===f)||{label:f,icon:''};
function renderChips(){
  const ativo=!query&&filt!=='todos',nAtivo=ativo?(filt==='caneca'&&sub?2:1):0,bd=$('filtroBadge');
  if(bd.hidden===!!nAtivo||bd.textContent!==String(nAtivo)){bd.textContent=nAtivo;bd.hidden=!nAtivo;if(nAtivo)bd.animate([{transform:'scale(.2)'},{transform:'scale(1.25)'},{transform:'scale(1)'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'});}
  filtroBtn.classList.toggle('tem',!!nAtivo);
  /* etiquetas do filtro ativo (some quando é "Todos") */
  let h='';
  if(ativo){const p=prodInfo(filt);h+=`<button type="button" class="fa-tag" data-tira="prod" title="Tirar este filtro"><span>${p.icon}</span>${esc(p.label)}<i>✕</i></button>`;
    if(filt==='caneca'&&sub){const t=THEMES.find(x=>x.id===sub);if(t)h+=`<span class="fa-sep">›</span><button type="button" class="fa-tag" data-tira="tema" title="Tirar este filtro"><span>${t.icon}</span>${esc(t.label)}<i>✕</i></button>`;}}
  if(filtroAtivo.dataset.h!==h){filtroAtivo.dataset.h=h;filtroAtivo.innerHTML=h;filtroAtivo.classList.toggle('on',!!h);}
  if(!filtroPop.hidden)renderPainel();
}
function renderPainel(){
  $('fpProd').innerHTML=PRODS().map((p,i)=>{const on=!query&&p.id===filt;
    return `<button type="button" role="radio" aria-checked="${on}" class="fp-op${on?' on':''}" data-f="${p.id}" style="--i:${i}"><span class="ic">${p.icon}</span><b>${p.label}</b><small>${cntProd(p.id)}</small><i class="ok">✓</i></button>`;}).join('');
  const mk=ORDER.filter(k=>ITEMS[k].kind==='m'),showT=!query&&filt==='caneca';
  $('fpTemasSec').classList.toggle('on',showT);
  $('fpTemas').innerHTML=[{id:'',label:'Todos os temas',icon:'✨',n:mk.length},...THEMES.map(t=>({...t,n:mk.filter(k=>ITEMS[k].theme===t.id).length}))].filter(t=>t.n).map((t,i)=>{const on=(sub||'')===t.id;
    return `<button type="button" role="radio" aria-checked="${on}" class="fp-tm${on?' on':''}" data-s="${t.id}" style="--i:${i}"><span class="ic">${t.icon}</span>${t.label}<small>${t.n}</small></button>`;}).join('');
  const n=visible().length,el=$('fpN');
  $('fpNt').textContent=n===1?'cenário':'cenários';
  if(el.textContent!==String(n)){el.textContent=n;el.animate([{transform:'translateY(-6px)',opacity:0},{transform:'none',opacity:1}],{duration:260,easing:'ease-out'});}
}
function abrirFiltro(){
  if(!filtroPop.hidden)return;
  filtroPop.style.setProperty('--fp-top',(document.querySelector('.lib-top').offsetHeight+6)+'px');
  renderPainel();filtroPop.hidden=false;fpFundo.hidden=false;filtroBtn.setAttribute('aria-expanded','true');filtroBtn.classList.add('aberto');
  filtroPop.classList.remove('sai');void filtroPop.offsetWidth;filtroPop.classList.add('entra');
  requestAnimationFrame(()=>{const a=filtroPop.querySelector('.fp-op.on')||filtroPop.querySelector('.fp-op');a&&a.focus({preventScroll:true});});
}
function fecharFiltro(foco){
  if(filtroPop.hidden)return;
  filtroBtn.setAttribute('aria-expanded','false');filtroBtn.classList.remove('aberto');fpFundo.hidden=true;
  filtroPop.classList.remove('entra');filtroPop.classList.add('sai');
  setTimeout(()=>{if(filtroPop.classList.contains('sai')){filtroPop.hidden=true;filtroPop.classList.remove('sai');}},200);
  if(foco)filtroBtn.focus();
}
filtroBtn.addEventListener('click',e=>{ripple(filtroBtn,e);filtroPop.hidden?abrirFiltro():fecharFiltro();});
$('filtroFechar').addEventListener('click',()=>fecharFiltro(true));
$('fpVer').addEventListener('click',()=>fecharFiltro(true));
$('fpLimpar').addEventListener('click',e=>{ripple(e.currentTarget,e);selectFilter('todos');});
fpFundo.addEventListener('click',()=>fecharFiltro());
document.addEventListener('pointerdown',e=>{if(!filtroPop.hidden&&!filtroPop.contains(e.target)&&!filtroBtn.contains(e.target))fecharFiltro();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!filtroPop.hidden){e.stopPropagation();fecharFiltro(true);}},true);
$('fpProd').addEventListener('click',e=>{const c=e.target.closest('.fp-op');if(!c)return;ripple(c,e);
  const f=c.dataset.f;selectFilter(f,f==='caneca'?sub:null);
  if(f==='caneca')requestAnimationFrame(()=>$('fpTemasSec').scrollIntoView({block:'nearest',behavior:'smooth'}));});
$('fpTemas').addEventListener('click',e=>{const c=e.target.closest('.fp-tm');if(!c)return;ripple(c,e);selectFilter('caneca',c.dataset.s||null);});
filtroAtivo.addEventListener('click',e=>{const t=e.target.closest('[data-tira]');if(!t)return;
  t.classList.add('saindo');setTimeout(()=>t.dataset.tira==='tema'?selectFilter('caneca',null):selectFilter('todos'),160);});
function thumbEl(k,i){
  const it=ITEMS[k],b=document.createElement('button');b.type='button';b.className='thumb'+(k===active?' active':'');b.dataset.key=k;
  b.style.setProperty('--i',Math.min(i,16));b.setAttribute('aria-label',it.name);if(k===active)b.setAttribute('aria-current','true');
  const f=favs.has(k);
  b.innerHTML=`<span class="im"><img alt="" src="${it.thumb}" loading="lazy" decoding="async" draggable="false"></span><span class="cap">${esc(it.name)}</span>${cobrando()&&nivelDe(k)?(nivelDe(k)===2?'<span class="pm" title="Cena ★ Premium">★</span>':'<span class="pm pro" title="Cena PRO">PRO</span>'):''}<span class="tick">✓</span><span class="fv${f?' on':''}" data-fv role="button" aria-label="Favoritar">${f?'♥':'♡'}</span>`;
  return b;
}
function renderGrid(){
  const keys=visible();
  $('sceneCount').textContent=keys.length===ORDER.length?ORDER.length+' cenários':keys.length+' de '+ORDER.length;
  gallery.innerHTML='';
  if(!keys.length){
    gallery.innerHTML=query?`<div class="empty"><b>🔍</b>Nenhum cenário para “${esc(query)}”.<br><button type="button" data-act="clear">Limpar busca</button></div>`
      :`<div class="empty"><b>🤍</b>Você ainda não favoritou cenários.<br>Toque no coração na pré-visualização.<br><button type="button" data-act="all">Ver todos</button></div>`;
    return;
  }
  const frag=document.createDocumentFragment();let i=0;
  if(filt==='todos'&&!query&&!mqDock.matches){
    GROUPS.forEach(g=>{const ks=keys.filter(k=>groupOf(k)===g);if(!ks.length)return;
      const h=document.createElement('div');h.className='gh';
      h.innerHTML=`<span>${g.icon}</span>${g.label}<small>${ks.length}</small><button type="button" data-f="${g.kind==='g'?g.id:'caneca'}" data-s="${g.kind==='m'?g.id:''}">ver só este</button>`;frag.appendChild(h);
      ks.forEach(k=>frag.appendChild(thumbEl(k,i++)));});
  }else keys.forEach(k=>frag.appendChild(thumbEl(k,i++)));
  gallery.appendChild(frag);gallery.scrollTo({left:0,top:0,behavior:'auto'});
  const act=gallery.querySelector('.thumb.active');if(act)requestAnimationFrame(()=>act.scrollIntoView({block:'nearest',inline:'center',behavior:'auto'}));
}
function updateStage(animate=true){
  if(!active)return;
  const g=groupOf(active),list=navList(),i=list.indexOf(active);
  pillIc.textContent=g.icon;pillName.textContent=ITEMS[active].name;
  if(animate){pill.classList.remove('swap');void pill.offsetWidth;pill.classList.add('swap');}
  counter.textContent=(i+1)+' / '+list.length;
  const f=favs.has(active);favBtn.classList.toggle('on',f);favBtn.setAttribute('aria-pressed',f);
  document.querySelectorAll('.thumb').forEach(el=>{const on=el.dataset.key===active;el.classList.toggle('active',on);on?el.setAttribute('aria-current','true'):el.removeAttribute('aria-current');});
  const a=gallery.querySelector('.thumb.active');if(a)a.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
}
function selectFilter(f,s=null){
  filt=f;sub=s||null;query='';searchInput.value='';searchBox.classList.remove('has');store.set('filt',f);store.set('sub',sub);
  renderChips();renderGrid();updateStage(false);
}
function clearSearch(){query='';searchInput.value='';searchBox.classList.remove('has');renderChips();renderGrid();updateStage(false);}
function syncFav(k){
  document.querySelectorAll(`.thumb[data-key="${k}"] .fv`).forEach(el=>{const f=favs.has(k);el.classList.toggle('on',f);el.textContent=f?'♥':'♡';});
}
function toggleFav(k=active){
  if(!k)return;
  if(favs.has(k)){favs.delete(k);toast('Removido dos favoritos');}else{favs.add(k);toast('❤️ Adicionado aos favoritos');}
  saveFavs();renderChips();
  if(filt==='favoritos'&&!query)renderGrid();else syncFav(k);
  updateStage(false);
}

/* ---------- troca de cenário: escolhe o motor certo (camiseta/ecobag ou caneca) ---------- */
function setMode(m){
  mode=m;document.body.dataset.mode=m;
  if(m==='g')wrap.classList.remove('transp');
  refreshArtChip();
}
async function load(key){
  const it=ITEMS[key];if(!it)return false;
  const my=++seq;active=key;store.set('scene',key);
  setMode(it.kind);updateStage();pushColor(key);wrap.classList.add('loading');await nextFrame();
  const ok=it.kind==='g'?await Garment.load(it.id):await Mug.loadScene(key);
  if(my!==seq)return false;
  wrap.classList.remove('loading');
  if(!ok){toast('Não foi possível carregar este cenário.');return false;}
  renderColorUI();if(it.kind==='g')autoModo(CORES[prodOf(key)]||null,true);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)(it.kind==='g'?$('preview'):$('mockup')).animate([{opacity:.35,transform:'scale(1.025)',filter:'blur(5px)'},{opacity:1,transform:'none',filter:'blur(0)'}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'});
  return true;
}
const nextFrame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
function go(d){const list=navList();if(list.length<2)return;let i=list.indexOf(active);i=(i+d+list.length)%list.length;load(list[i]);}
function randomScene(){
  const pool=ORDER.filter(k=>k!==active),k=pool[Math.floor(Math.random()*pool.length)];
  if(!visible().includes(k)&&!query){filt='todos';sub=null;store.set('filt','todos');renderChips();renderGrid();}
  load(k);toast('🎲 '+ITEMS[k].name);
}

/* ---------- eventos da biblioteca ---------- */
gallery.addEventListener('click',e=>{
  const gb=e.target.closest('.gh button');if(gb){selectFilter(gb.dataset.f,gb.dataset.s);return;}
  const act=e.target.closest('[data-act]');if(act){act.dataset.act==='clear'?clearSearch():selectFilter('todos');return;}
  const th=e.target.closest('.thumb');if(!th)return;
  if(e.target.closest('[data-fv]')){e.stopPropagation();toggleFav(th.dataset.key);return;}
  ripple(th,e);if(th.dataset.key!==active)load(th.dataset.key);
});
gallery.addEventListener('pointerover',e=>{const t=e.target.closest('.thumb');if(t&&ITEMS[t.dataset.key].kind==='g')new Image().src=`assets/cena-${p2(ITEMS[t.dataset.key].id)}.webp`;});
let searchTimer=null;
searchInput.addEventListener('input',()=>{
  clearTimeout(searchTimer);
  searchTimer=setTimeout(()=>{query=searchInput.value.trim();searchBox.classList.toggle('has',!!searchInput.value);renderChips();renderGrid();updateStage(false);},120);
  searchBox.classList.toggle('has',!!searchInput.value);
});
$('searchClear').addEventListener('click',()=>{clearSearch();searchInput.focus();});
$('prevBtn').addEventListener('click',()=>go(-1));
$('nextBtn').addEventListener('click',()=>go(1));
$('randomBtn').addEventListener('click',randomScene);
favBtn.addEventListener('click',()=>toggleFav());
/* deslizar na pré-visualização (celular) */
(()=>{let sx=0,sy=0,t0=0,on=false;
  wrap.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||mode!=='m')return;on=true;sx=e.clientX;sy=e.clientY;t0=performance.now();});
  wrap.addEventListener('pointerup',e=>{if(!on)return;on=false;const dx=e.clientX-sx,dy=e.clientY-sy;
    if(Math.abs(dx)>56&&Math.abs(dx)>Math.abs(dy)*1.6&&performance.now()-t0<700)go(dx<0?1:-1);});
  wrap.addEventListener('pointercancel',()=>on=false);
})();



/* ---------- galeria expandida ---------- */
const gm=$('galleryModal'),gmScroll=$('gmScroll'),gmIndex=$('gmIndex'),gmSearch=$('gmSearch');
let gmObserver=null;
function buildModal(){
  const q=norm(gmSearch.value.trim()).split(/\s+/).filter(Boolean),match=k=>!q.length||q.every(w=>hay(k).includes(w));
  const secs=[];
  if(favs.size)secs.push({id:'favoritos',label:'Favoritos',icon:'❤️',keys:ORDER.filter(k=>favs.has(k)&&match(k))});
  GROUPS.forEach(g=>secs.push({id:g.kind+'-'+g.id,label:g.label,icon:g.icon,keys:ORDER.filter(k=>groupOf(k)===g&&match(k))}));
  const vis=secs.filter(s=>s.keys.length);let total=0;vis.forEach(s=>{if(s.id!=='favoritos')total+=s.keys.length;});
  $('gmCount').textContent=total+' cenários';
  gmIndex.innerHTML=vis.map(s=>`<button type="button" class="chip" data-target="gm-${s.id}"><span class="ic">${s.icon}</span>${s.label}<span class="n">${s.keys.length}</span></button>`).join('');
  gmScroll.innerHTML='';
  if(!vis.length){gmScroll.innerHTML='<div class="gm-empty"><b>🔍</b>Nenhum cenário encontrado.</div>';return;}
  let i=0;
  vis.forEach(s=>{const sec=document.createElement('section');sec.className='gm-sec';sec.id='gm-'+s.id;
    sec.innerHTML=`<h3><span>${s.icon}</span>${s.label}<small>${s.keys.length}</small></h3>`;
    const grid=document.createElement('div');grid.className='gm-grid';s.keys.forEach(k=>grid.appendChild(thumbEl(k,i++%12)));
    sec.appendChild(grid);gmScroll.appendChild(sec);});
  if(gmObserver)gmObserver.disconnect();
  gmObserver=new IntersectionObserver(es=>{es.forEach(en=>{if(en.isIntersecting){gmIndex.querySelectorAll('.chip').forEach(c=>c.classList.toggle('active',c.dataset.target===en.target.id));
    const a=gmIndex.querySelector('.chip.active');if(a)a.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});}});},{root:gmScroll,rootMargin:'-8% 0px -82% 0px'});
  gmScroll.querySelectorAll('.gm-sec').forEach(s=>gmObserver.observe(s));
}
function openGallery(){gmSearch.value='';$('gmSearchBox').classList.remove('has');buildModal();gm.classList.add('on');gm.setAttribute('aria-hidden','false');document.body.classList.add('gm-open');
  setTimeout(()=>{const a=gmScroll.querySelector('.thumb.active');if(a)a.scrollIntoView({block:'center',behavior:'auto'});},60);}
function closeGallery(){gm.classList.remove('on');gm.setAttribute('aria-hidden','true');document.body.classList.remove('gm-open');}
$('expandBtn').addEventListener('click',openGallery);
$('gmClose').addEventListener('click',closeGallery);
gmIndex.addEventListener('click',e=>{const c=e.target.closest('.chip');if(!c)return;ripple(c,e);document.getElementById(c.dataset.target)?.scrollIntoView({behavior:'smooth',block:'start'});});
gmScroll.addEventListener('click',e=>{const t=e.target.closest('.thumb');if(!t)return;
  if(e.target.closest('[data-fv]')){toggleFav(t.dataset.key);return;}
  ripple(t,e);closeGallery();if(t.dataset.key!==active)load(t.dataset.key);});
let gmTimer=null;gmSearch.addEventListener('input',()=>{$('gmSearchBox').classList.toggle('has',!!gmSearch.value);clearTimeout(gmTimer);gmTimer=setTimeout(buildModal,120);});
$('gmSearchClear').addEventListener('click',()=>{gmSearch.value='';$('gmSearchBox').classList.remove('has');buildModal();gmSearch.focus();});
(()=>{
  const sp=$('splitter'),root=document.documentElement,lib=document.querySelector('.library');
  const clampW=w=>Math.max(330,Math.min(w,Math.min(980,innerWidth*0.62)));
  const apply=w=>{root.style.setProperty('--libw',clampW(w)+'px');};
  const saved=store.get('libw',null);if(saved)apply(saved);
  let drag=false;
  sp.addEventListener('pointerdown',e=>{drag=true;sp.setPointerCapture(e.pointerId);sp.classList.add('drag');document.body.classList.add('resizing');});
  sp.addEventListener('pointermove',e=>{if(!drag)return;const r=lib.getBoundingClientRect();apply(r.right-e.clientX);});
  const end=e=>{if(!drag)return;drag=false;sp.classList.remove('drag');document.body.classList.remove('resizing');store.set('libw',Math.round(lib.getBoundingClientRect().width));};
  sp.addEventListener('pointerup',end);sp.addEventListener('pointercancel',end);
  sp.addEventListener('dblclick',()=>{root.style.removeProperty('--libw');store.set('libw',null);toast('Largura da galeria restaurada');});
  sp.addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const w=lib.getBoundingClientRect().width+(e.key==='ArrowLeft'?32:-32);apply(w);store.set('libw',Math.round(clampW(w)));});
})();


/* ---------- arte compartilhada: a mesma estampa vale para camisetas, ecobags e canecas ---------- */
let userArt=null,exG=null,exM=null;
function refreshArtChip(){
  const img=userArt?userArt.img:(mode==='g'?exG:exM);
  $('artChip').classList.toggle('on',!!img);if(img)$('artThumb').src=img.src;
  $('artName').textContent=userArt?userArt.name:'Arte de exemplo';
  $('artClear').style.display=userArt?'':'none';
}
function applyUserArt(img,name,blob){
  userArt={img,name,blob};Garment.setArt(img);Mug.setArt(img,name,false,mode!=='m');refreshArtChip();
  if(mode==='g')toast('Arte aplicada ✓');if(mqDock.matches)closePanel();guiaMarca('arte');
}
async function resetArt(quiet){
  userArt=null;$('artInput').value='';Garment.setArt(exG);Mug.setArt(exM,'arte de exemplo',true,true);refreshArtChip();if(!quiet)toast('Arte de exemplo restaurada');
}
async function useFile(f){
  if(!f)return;
  if(!/^image\//.test(f.type)&&!/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name))return toast('Escolha uma imagem PNG, JPG ou WebP.');
  if(f.size>40e6)return toast('Arquivo acima de 40 MB.');
  try{const i=new Image();i.src=URL.createObjectURL(f);await i.decode();applyUserArt(i,f.name,f);saveEst(f);}
  catch(e){toast('Não foi possível abrir essa imagem. Tente PNG ou JPG.');}
}
$('artInput').addEventListener('change',e=>useFile(e.target.files?.[0]));
$('uploadTop').addEventListener('click',()=>$('artInput').click());
$('resetBtn').addEventListener('click',()=>resetArt());$('artClear').addEventListener('click',()=>resetArt());
['dragenter','dragover'].forEach(ev=>wrap.addEventListener(ev,e=>{e.preventDefault();wrap.classList.add('drag');}));
['dragleave','drop'].forEach(ev=>wrap.addEventListener(ev,e=>{e.preventDefault();wrap.classList.remove('drag');}));
wrap.addEventListener('drop',e=>useFile(e.dataTransfer.files?.[0]));

/* ---------- exportação: PNG, JPG, copiar e ZIP em lote (os dois produtos) ---------- */
const dlBtn=$('downloadBtn'),caretBtn=$('exportCaret'),exportMenu=$('exportMenu');
let outFmt=store.get('fmt','png');if(outFmt!=='png'&&outFmt!=='jpg')outFmt='png';
const slug=s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const blobNow=type=>mode==='g'?Garment.blob(type):Mug.blob(type);
const pxNow=()=>mode==='g'?Garment.size():Mug.size();
function syncFmt(){
  $('fmtLabel').textContent=outFmt.toUpperCase();
  $('pngS').textContent=mode==='g'?pxNow()+' × '+pxNow()+' · tamanho definido em Exportação':'1800 × 1800 · máxima qualidade';
  exportMenu.querySelectorAll('[data-act="png"],[data-act="jpg"]').forEach(b=>b.classList.toggle('cur',b.dataset.act===outFmt));
}
function saveBlob(b,name){const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(b);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
/* toda imagem que sai do site passa por aqui: com as assinaturas ligadas, js/conta.js aplica limites, cenas premium e marca d'água */
const saida=async(b,k=active,n=1,lote=false)=>(b&&window.AlmatieConta)?AlmatieConta.saida(b,{nivel:nivelDe(k),n,silencioso:lote}):b;
const cobrando=()=>!!(window.AlmatieConta?AlmatieConta.estado().cobrar&&!AlmatieConta.estado().admin:window.CONTA_CONFIG&&CONTA_CONFIG.cobrar);
const fileName=(ext)=>`almatie-${mode==='g'?slug(ITEMS[active].name):active}-${pxNow()}px${mode==='g'&&ext==='png'&&$('expArt').checked?'-estampa':''}.${ext}`;
async function doDownload(type=outFmt){
  if(dlBtn.classList.contains('busy'))return;dlBtn.classList.add('busy');
  try{let b=await blobNow(type);if(!b)throw 0;b=await saida(b);if(!b){dlBtn.classList.remove('busy');return;}saveBlob(b,fileName(type));dlBtn.classList.add('done');toast(`Mockup baixado ✓ · ${type.toUpperCase()} ${pxNow()} × ${pxNow()}`);setTimeout(()=>dlBtn.classList.remove('done'),1800);guiaMarca('baixar');}
  catch(e){toast('Este tamanho é grande demais para o aparelho. Escolha um menor em Exportação.');}
  dlBtn.classList.remove('busy');
}
async function copyImage(){
  try{const b=await saida(await blobNow('png'));if(!b)return;await navigator.clipboard.write([new ClipboardItem({'image/png':b})]);toast('Imagem copiada ✓ · é só colar');guiaMarca('baixar');}
  catch(e){toast('Não foi possível copiar aqui. Use Baixar.');}
}
/* compartilhar (celular): abre a lista do sistema — WhatsApp, Instagram, e-mail… Sem suporte, baixa a imagem */
let sharing=false;
async function shareImage(){
  if(sharing)return;sharing=true;wrap.classList.add('loading');
  try{
    const b=await saida(await blobNow('jpg'));if(!b)return;
    const f=new File([b],fileName('jpg'),{type:'image/jpeg'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){
      try{await navigator.share({files:[f],title:ITEMS[active].name,text:'Mockup feito no Almatiê Art'});guiaMarca('baixar');}
      catch(e){if(e&&e.name!=='AbortError')throw e;}
    }else{saveBlob(b,f.name);toast('Imagem baixada ✓ · anexe no WhatsApp pela galeria');guiaMarca('baixar');}
  }catch(e){toast('Não foi possível compartilhar daqui. Use Baixar.');}
  finally{sharing=false;wrap.classList.remove('loading');}
}
const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
const crc32=u8=>{let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=crcT[(c^u8[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
async function buildZip(files){
  const enc=new TextEncoder(),parts=[],central=[];let offset=0;const d=new Date();
  const dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
  for(const f of files){
    const data=new Uint8Array(await f.blob.arrayBuffer()),name=enc.encode(f.name),crc=crc32(data);
    const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);
    parts.push(h.buffer,name,data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(12,tm,true);c.setUint16(14,dt,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
    central.push(c.buffer,name);offset+=30+name.length+data.length;
  }
  let cs=0;central.forEach(b=>cs+=b.byteLength);
  const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,offset,true);
  return new Blob([...parts,...central,e.buffer],{type:'application/zip'});
}

let batchStop=false,batchBusy=false;
async function exportBatch(keys,label){
  if(batchBusy)return;if(!keys.length){toast('Nenhum cenário nesta seleção.');return;}
  if(window.AlmatieConta&&!(await AlmatieConta.podeLote(keys.length)))return;
  batchBusy=true;batchStop=false;const keep=active,files=[],box=$('batch');
  $('batchTitle').textContent='Gerando '+keys.length+' mockups…';box.hidden=false;
  for(let i=0;i<keys.length&&!batchStop;i++){
    $('batchInfo').textContent=`${i+1} de ${keys.length} · ${ITEMS[keys[i]].name}`;$('batchBar').style.width=(i/keys.length*100)+'%';
    if(!await load(keys[i]))continue;await nextFrame();
    const b=await saida(await blobNow(outFmt),keys[i],1,true);if(b)files.push({name:`${p2(i+1)}-${slug(ITEMS[keys[i]].name)}.${outFmt}`,blob:b});
  }
  $('batchBar').style.width='100%';
  if(!batchStop&&files.length<keys.length&&files.length)toast(`${keys.length-files.length} cena(s) ficaram de fora (premium ou limite do plano).`,3600);
  if(!batchStop&&files.length){$('batchTitle').textContent='Compactando…';const z=await buildZip(files);saveBlob(z,`almatie-mockups-${slug(label)}.zip`);toast(`ZIP pronto ✓ · ${files.length} mockups`);guiaMarca('baixar');}
  box.hidden=true;batchBusy=false;
  if(keep&&keep!==active)await load(keep);
}
$('batchCancel').addEventListener('click',()=>{batchStop=true;});

/* ---------- gerar em massa: várias artes × vários cenários, num ZIP ----------
   Completo: cada arte em todos os cenários selecionados (uma pasta por arte).
   Aleatório: um mockup por arte; os cenários se alternam por sorteio, sem repetir até usar todos.
   Segue as regras do plano (podeLote antes; saida() em cada imagem: limite, nível PRO/Premium e marca d'água). */
const massa={sel:new Set(),artes:[],fmt:outFmt,grupo:'todos',busca:''};
const MASSA_MAX_ARTES=60,MASSA_MAX_IMAGENS=400;
const massaLivre=k=>!cobrando()||!window.AlmatieConta||AlmatieConta.liberado(nivelDe(k));
function massaVisiveis(){
  let ks=ORDER;
  if(massa.grupo==='selecionados')ks=ks.filter(k=>massa.sel.has(k));
  else if(massa.grupo==='favoritos')ks=ks.filter(k=>favs.has(k));
  else if(massa.grupo!=='todos')ks=ks.filter(k=>groupOf(k).id+':'+groupOf(k).kind===massa.grupo);
  if(massa.busca){const q=norm(massa.busca);ks=ks.filter(k=>hay(k).includes(q));}
  return ks;
}
function massaTotal(){
  const S=massa.sel.size,A=massa.artes.length;if(!S||!A)return 0;
  return S>1&&massaModo()==='aleatorio'?A:A*S;
}
const massaModo=()=>(document.querySelector('input[name="massaModo"]:checked')||{}).value||'completo';
function massaGrupos(){
  const sel=$('massaGrupo'),ops=[['todos','Todos os cenários ('+ORDER.length+')']];
  ops.push(['selecionados','✓ Só os selecionados ('+massa.sel.size+')']);
  if(favs.size)ops.push(['favoritos','❤️ Favoritos ('+ORDER.filter(k=>favs.has(k)).length+')']);
  GROUPS.forEach(g=>{const n=ORDER.filter(k=>groupOf(k)===g).length;if(n)ops.push([g.id+':'+g.kind,`${g.icon} ${g.label} (${n})`]);});
  sel.innerHTML=ops.map(([v,t])=>`<option value="${v}">${esc(t)}</option>`).join('');sel.value=massa.grupo;
}
function massaDesenharCenas(){
  const ks=massaVisiveis(),grade=$('massaGrade');
  grade.innerHTML=ks.length?ks.map(k=>{const it=ITEMS[k],livre=massaLivre(k),nv=nivelDe(k);
    return `<button type="button" class="massa-cena${massa.sel.has(k)?' on':''}${livre?'':' lock'}" data-k="${k}" aria-pressed="${massa.sel.has(k)}" title="${esc(it.name)}${livre?'':nv===2?' · Premium: precisa do plano Premium':' · PRO: precisa de um plano pago'}"><img src="${it.thumb}" alt="" loading="lazy"><span>${esc(it.name)}</span></button>`;}).join('')
    :'<p class="hint" style="grid-column:1/-1">Nenhum cenário com esse filtro.</p>';
  massaResumo();
}
function massaDesenharArtes(){
  $('massaArtes').innerHTML=massa.artes.map((a,i)=>`<div class="massa-arte" title="${esc(a.name)}"><img src="${a.img.src}" alt=""><span>${esc(a.name)}</span><button type="button" data-i="${i}" aria-label="Tirar ${esc(a.name)}">✕</button></div>`).join('');
  massaResumo();
}
function massaResumo(){
  const S=massa.sel.size,A=massa.artes.length,T=massaTotal();
  $('massaCenN').textContent=S?S+(S===1?' selecionado':' selecionados'):'nenhum selecionado';
  const os=$('massaGrupo').querySelector('option[value="selecionados"]');if(os)os.textContent='✓ Só os selecionados ('+S+')';
  $('massaArtN').textContent=A?A+(A===1?' arte':' artes'):'nenhuma arte';
  $('massaModoSec').hidden=S<2;
  $('massaResumo').innerHTML=!S||!A?'Escolha os cenários e envie as artes.'
    :T>MASSA_MAX_IMAGENS?`<b>${T} mockups</b> passam do limite de ${MASSA_MAX_IMAGENS} por vez. Diminua os cenários ou as artes.`
    :`Serão gerados <b>${T} mockup${T===1?'':'s'}</b>`+(S>1&&massaModo()==='aleatorio'?` (1 por arte, alternando ${S} cenários)`:A>1&&S>1?` (${A} artes × ${S} cenários)`:'')+'.';
  $('massaGerar').disabled=!T||T>MASSA_MAX_IMAGENS;
  document.querySelectorAll('.massa-fmt button').forEach(b=>{const on=b.dataset.fmt===massa.fmt;b.classList.toggle('on',on);b.setAttribute('aria-checked',on);});
}
function abrirMassa(){
  massa.fmt=outFmt;
  if(!massa.sel.size&&active&&massaLivre(active))massa.sel.add(active);
  if(!massa.artes.length&&userArt)massa.artes.push({img:userArt.img,name:userArt.name||'arte'});
  massaGrupos();massaDesenharCenas();massaDesenharArtes();
  $('massa').hidden=false;if(mqDock.matches)closePanel();
}
const fecharMassa=()=>{$('massa').hidden=true;};
$('massaFechar').addEventListener('click',fecharMassa);
$('massa').addEventListener('click',e=>{if(e.target.id==='massa')fecharMassa();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('massa').hidden){e.stopPropagation();fecharMassa();}});
$('massaAtalho').addEventListener('click',abrirMassa);
$('massaGrupo').addEventListener('change',e=>{massa.grupo=e.target.value;massaDesenharCenas();});
$('massaBusca').addEventListener('input',e=>{massa.busca=e.target.value.trim();massaDesenharCenas();});
$('massaTodos').addEventListener('click',()=>{massaVisiveis().filter(massaLivre).forEach(k=>massa.sel.add(k));massaDesenharCenas();});
$('massaNenhum').addEventListener('click',()=>{massa.sel.clear();massaDesenharCenas();});
$('massaGrade').addEventListener('click',e=>{const b=e.target.closest('.massa-cena');if(!b)return;const k=b.dataset.k;
  if(!massaLivre(k)){toast(nivelDe(k)===2?'Cenário ★ Premium: disponível no plano Premium.':'Cenário PRO: disponível nos planos pagos.');return;}
  massa.sel.has(k)?massa.sel.delete(k):massa.sel.add(k);b.classList.toggle('on',massa.sel.has(k));b.setAttribute('aria-pressed',massa.sel.has(k));massaResumo();});
$('massaArquivos').addEventListener('change',async e=>{
  const fs=[...(e.target.files||[])];e.target.value='';let ruins=0,grandes=0;
  for(const f of fs){
    if(massa.artes.length>=MASSA_MAX_ARTES){toast(`Até ${MASSA_MAX_ARTES} artes por vez.`);break;}
    if(!/^image\//.test(f.type)&&!/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name)){ruins++;continue;}
    if(f.size>40e6){grandes++;continue;}
    try{const i=new Image();i.src=URL.createObjectURL(f);await i.decode();massa.artes.push({img:i,name:f.name.replace(/\.[^.]+$/,'')});}catch(er){ruins++;}
  }
  if(ruins||grandes)toast(`${ruins+grandes} arquivo(s) ignorado(s)`+(grandes?' (acima de 40 MB)':'')+'.');
  massaDesenharArtes();
});
$('massaArtes').addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(!b)return;massa.artes.splice(+b.dataset.i,1);massaDesenharArtes();});
document.querySelectorAll('input[name="massaModo"]').forEach(r=>r.addEventListener('change',massaResumo));
document.querySelector('.massa-fmt').addEventListener('click',e=>{const b=e.target.closest('button[data-fmt]');if(!b)return;massa.fmt=b.dataset.fmt;massaResumo();});
// monta a lista de pares {arte, cenário} conforme o modo
function massaPares(){
  const cenas=ORDER.filter(k=>massa.sel.has(k)),artes=massa.artes;
  if(cenas.length>1&&massaModo()==='aleatorio'){
    const pares=[];let saco=[];
    const tirar=()=>{if(!saco.length){saco=cenas.slice();for(let i=saco.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[saco[i],saco[j]]=[saco[j],saco[i]];}}return saco.pop();};
    artes.forEach((a,i)=>pares.push({a,i,k:tirar()}));
    return pares;
  }
  const pares=[];artes.forEach((a,i)=>cenas.forEach(k=>pares.push({a,i,k})));return pares;
}
// coloca uma arte no produto que está na tela (camiseta/ecobag ou caneca), sem avisos
function massaUsarArte(a){Garment.setArt(a.img);Mug.setArt(a.img,a.name,false,true);}
function massaVoltarArte(){if(userArt){Garment.setArt(userArt.img);Mug.setArt(userArt.img,userArt.name,false,true);}else{Garment.setArt(exG);Mug.setArt(exM,'arte de exemplo',true,true);}refreshArtChip();}
$('massaGerar').addEventListener('click',async()=>{
  if(batchBusy)return;const pares=massaPares();if(!pares.length)return;
  if(window.AlmatieConta&&!(await AlmatieConta.podeLote(pares.length)))return;
  fecharMassa();batchBusy=true;batchStop=false;
  const keep=active,files=[],box=$('batch'),fmt=massa.fmt,completo=!(massa.sel.size>1&&massaModo()==='aleatorio');
  const p3=n=>String(n).padStart(3,'0'),usados=new Set();
  const nomeUnico=n=>{let x=n,c=2;while(usados.has(x))x=n.replace(/(\.[a-z]+)$/,`-${c++}$1`);usados.add(x);return x;};
  $('batchTitle').textContent=`Gerando ${pares.length} mockups…`;box.hidden=false;
  try{
    for(let i=0;i<pares.length&&!batchStop;i++){
      const {a,i:ai,k}=pares[i];
      $('batchInfo').textContent=`${i+1} de ${pares.length} · ${a.name} · ${ITEMS[k].name}`;$('batchBar').style.width=(i/pares.length*100)+'%';
      if(!await load(k))continue;
      massaUsarArte(a);await nextFrame();await nextFrame();
      const b=await saida(await blobNow(fmt),k,1,true);if(!b)continue;
      const arte=slug(a.name)||'arte-'+(ai+1),cena=slug(ITEMS[k].name);
      files.push({name:nomeUnico(completo?`${p2(ai+1)}-${arte}/${cena}.${fmt}`:`${p3(i+1)}-${arte}-${cena}.${fmt}`),blob:b});
    }
    $('batchBar').style.width='100%';
    if(!batchStop&&files.length<pares.length&&files.length)toast(`${pares.length-files.length} mockup(s) ficaram de fora (cenário bloqueado ou limite do plano).`,3600);
    if(!batchStop&&files.length){$('batchTitle').textContent='Compactando…';const z=await buildZip(files);saveBlob(z,`almatie-mockups-em-massa-${files.length}.zip`);toast(`ZIP pronto ✓ · ${files.length} mockups`);guiaMarca('baixar');}
    else if(!batchStop&&!files.length)toast('Nenhum mockup foi gerado (confira o seu plano).',3600);
  }finally{
    box.hidden=true;batchBusy=false;
    massaVoltarArte();if(keep)await load(keep);
  }
});
function openMenu(){
  const g=groupOf(active),gk=ORDER.filter(k=>groupOf(k)===g);
  $('zipThemeT').textContent=`Baixar ${g.label} (ZIP)`;$('zipThemeS').textContent=gk.length+' mockups com a sua arte';
  $('zipFavS').textContent=favs.size?favs.size+' mockups favoritados':'Favorite cenários com ♥ para usar';
  exportMenu.querySelector('[data-act="zip-favs"]').disabled=!favs.size;
  $('zipAllS').textContent=ORDER.length+' mockups · pode levar alguns minutos';
  syncFmt();exportMenu.hidden=false;caretBtn.setAttribute('aria-expanded','true');
}
function closeMenu(){exportMenu.hidden=true;caretBtn.setAttribute('aria-expanded','false');}
/* formatos de rede social: o mockup quadrado vira 4:5 (feed, recorte central) ou 9:16 (stories: imagem inteira sobre o próprio fundo desfocado) */
const loadBlobImg=b=>new Promise((ok,ko)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i);};i.onerror=()=>{URL.revokeObjectURL(u);ko();};i.src=u;});
async function social(fmt){
  if(dlBtn.classList.contains('busy'))return;dlBtn.classList.add('busy');
  const W=1080,H=fmt==='feed'?1350:1920;
  try{
    const src=await blobNow('jpg');if(!src)throw 0;const im=await loadBlobImg(src),iw=im.naturalWidth,ih=im.naturalHeight;
    const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.imageSmoothingQuality='high';
    if(fmt==='feed'){const k=Math.max(W/iw,H/ih),dw=iw*k,dh=ih*k;g.drawImage(im,(W-dw)/2,(H-dh)/2,dw,dh);}
    else{
      const k=Math.max(W/iw,H/ih),dw=iw*k,dh=ih*k;g.filter='blur(28px) brightness(.9)';g.drawImage(im,(W-dw)/2-40,(H-dh)/2-40,dw+80,dh+80);g.filter='none';
      const s=W/iw,fh=ih*s,y=(H-fh)/2;g.save();g.shadowColor='rgba(0,0,0,.28)';g.shadowBlur=40;g.shadowOffsetY=12;g.drawImage(im,0,y,W,fh);g.restore();
    }
    let b=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));b=await saida(b);if(!b){dlBtn.classList.remove('busy');return;}
    saveBlob(b,`almatie-${mode==='g'?slug(ITEMS[active].name):active}-${fmt}-${W}x${H}.jpg`);
    toast(`${fmt==='feed'?'Feed':'Stories'} baixado ✓ · ${W} × ${H}`);guiaMarca('baixar');
  }catch(e){toast('Não foi possível gerar esse formato aqui. Tente de novo.');}
  dlBtn.classList.remove('busy');
}
dlBtn.addEventListener('click',()=>doDownload());
caretBtn.addEventListener('click',e=>{e.stopPropagation();exportMenu.hidden?openMenu():closeMenu();});
document.addEventListener('click',e=>{if(!exportMenu.hidden&&!e.target.closest('#exportWrap'))closeMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!exportMenu.hidden){closeMenu();caretBtn.focus();}},true);
exportMenu.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const a=b.dataset.act;closeMenu();
  if(a==='png'||a==='jpg'){outFmt=a;store.set('fmt',a);syncFmt();doDownload(a);}
  else if(a==='copy')copyImage();
  else if(a==='feed'||a==='stories')social(a);
  else if(a==='share')shareImage();
  else if(a==='zip-theme'){const g=groupOf(active);exportBatch(ORDER.filter(k=>groupOf(k)===g),g.label);}
  else if(a==='zip-favs')exportBatch(ORDER.filter(k=>favs.has(k)),'favoritos');
  else if(a==='zip-all')exportBatch(ORDER.slice(),'todos');
  else if(a==='massa')abrirMassa();
});
$('expSize').addEventListener('change',syncFmt);

/* ---------- projetos salvos e biblioteca de estampas (IndexedDB do navegador) ---------- */
const DB=new Promise((ok,ko)=>{const r=indexedDB.open('almatie',1);r.onupgradeneeded=()=>{r.result.createObjectStore('projetos',{keyPath:'id'});r.result.createObjectStore('estampas',{keyPath:'id'});};r.onsuccess=()=>ok(r.result);r.onerror=ko;});
const db=(st,m,f)=>DB.then(d=>new Promise((ok,ko)=>{const t=d.transaction(st,m),r=f(t.objectStore(st));t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>ko(t.error);}));
const saveEst=async f=>{try{const id=f.name+'|'+f.size,old=await db('estampas','readonly',s=>s.get(id));await db('estampas','readwrite',s=>s.put({id,nome:f.name,blob:f,fav:old?old.fav:false,t:Date.now()}));}catch(e){}};
let tab='p';
async function dlg(){
  const d=$('dlg'),b=$('dbody');document.querySelectorAll('#dtabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===tab));
  if(tab==='p'){
    const l=(await db('projetos','readonly',s=>s.getAll())).sort((a,c)=>c.t-a.t);
    b.innerHTML=`<div class="row"><input id="pn" placeholder="Nome do projeto" value="${esc(userArt?userArt.name.replace(/\.[^.]+$/,''):'Meu projeto')}"><button class="btn primary" id="ps" type="button">Salvar projeto atual</button></div><div class="cards">${l.map(p=>`<div class="card"><img src="${p.thumb}" alt=""><b>${esc(p.nome)}</b><small>${new Date(p.t).toLocaleString('pt-BR')}</small><div><button class="btn ghost" data-o="${p.id}" type="button">Abrir</button> <button class="btn ghost" data-x="${p.id}" type="button">Excluir</button></div></div>`).join('')||'<p class="hint">Nenhum projeto salvo ainda.</p>'}</div>`;
    $('ps').onclick=async()=>{
      const t=document.createElement('canvas');t.width=t.height=240;t.getContext('2d').drawImage(mode==='g'?$('preview'):$('mockup'),0,0,240,240);
      await db('projetos','readwrite',s=>s.put({id:Date.now(),nome:$('pn').value||'Projeto',key:active,mode,state:mode==='g'?{P:Garment.getState()}:Mug.getState(),cor:{prod:prodOf(active),hex:CORES[prodOf(active)]||null,parte:corParte,tinta:corTinta},arte:userArt?userArt.blob:null,thumb:t.toDataURL('image/jpeg',.7),t:Date.now()}));
      toast('Projeto salvo ✓');dlg();};
    b.onclick=async e=>{
      const o=e.target.dataset.o,x=e.target.dataset.x;
      if(x){await db('projetos','readwrite',s=>s.delete(+x));dlg();}
      if(o){
        const p=await db('projetos','readonly',s=>s.get(+o));d.close();
        const k0=p.key||('g'+p2(p.cena));if(p.cor){CORES[p.cor.prod]=p.cor.hex;corParte=p.cor.parte||'all';corTinta=p.cor.tinta||'auto';store.set('cores',CORES);store.set('parte',corParte);store.set('tinta',corTinta);}
        await load(k0);
        if(p.arte){const i=new Image();i.src=URL.createObjectURL(p.arte);await i.decode();applyUserArt(i,p.arte.name||'arte',p.arte);}else await resetArt(true);
        const st=p.state||{P:p.P};if(ITEMS[active].kind==='g')Garment.setState(st.P);else Mug.setState(st);
        toast('Projeto aberto ✓');
      }};
  }else{
    const l=(await db('estampas','readonly',s=>s.getAll())).sort((a,c)=>(c.fav-a.fav)||c.t-a.t);
    b.innerHTML=`<div class="cards">${l.map(p=>`<div class="card"><img src="${URL.createObjectURL(p.blob)}" alt="" data-u="${esc(p.id)}"><b>${esc(p.nome)}</b><div><button class="btn ghost" data-f="${esc(p.id)}" type="button">${p.fav?'★ Favorita':'☆ Favoritar'}</button> <button class="btn ghost" data-x="${esc(p.id)}" type="button">Excluir</button></div></div>`).join('')||'<p class="hint">As estampas que você enviar ficam guardadas aqui.</p>'}</div>`;
    b.onclick=async e=>{
      const t=e.target.dataset,r=id=>db('estampas','readonly',s=>s.get(id));
      if(t.f){const p=await r(t.f);p.fav=!p.fav;await db('estampas','readwrite',s=>s.put(p));dlg();}
      else if(t.x){await db('estampas','readwrite',s=>s.delete(t.x));dlg();}
      else if(t.u){const p=await r(t.u);d.close();await useFile(new File([p.blob],p.nome,{type:p.blob.type}));}
    };
  }
  if(!d.open)d.showModal();
}
$('projBtn').onclick=()=>{tab='p';dlg();};$('dx').onclick=()=>$('dlg').close();
document.querySelectorAll('#dtabs button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;dlg();});

/* ---------- cor do produto (camiseta, ecobag e caneca) ---------- */
const CORES=store.get('cores',{});
let corParte=store.get('parte','all'),corTinta=store.get('tinta','auto'),autoOp=false;
const prodOf=k=>ITEMS[k].kind==='m'?'caneca':ITEMS[k].cat==='ecobag'?'ecobag':'camiseta';
const isDark=h=>!!h&&Cor.lumOf(h)<.12;
function pushColor(key){                                 // entrega ao motor a cor do produto do cenário
  const it=ITEMS[key],hex=CORES[prodOf(key)]||null;
  if(it.kind==='g')Garment.setTint(hex,true);
  else Mug.setColor(hex,corParte,!!hex&&(corTinta==='opq'||(corTinta==='auto'&&isDark(hex))));
}
function autoModo(hex,silent){                           // cores escuras: tinta multiply some; a estampa precisa ser opaca
  const sel=$('modo');
  if(isDark(hex)&&sel.value==='mult'){sel.value='op';sel.dispatchEvent(new Event('change'));autoOp=true;if(!silent)toast('Cor escura: estampa opaca ativada');}
  else if(!isDark(hex)&&autoOp&&sel.value==='op'){sel.value='mult';sel.dispatchEvent(new Event('change'));autoOp=false;}
}
function buildSwatches(){
  $('colorSw').innerHTML=Cor.PALETA.map(c=>`<button type="button" class="${c.hex?'':'orig'}" data-hex="${c.hex||''}" style="--c:${c.hex||'#fff'}" title="${c.nome}" aria-label="${c.nome}"></button>`).join('');
}
function renderColorUI(){
  const prod=prodOf(active),hex=CORES[prod]||'';
  $('colorLbl').textContent='Cor da '+prod;
  $('colorSw').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.hex===hex));
  if(hex)$('colorPick').value=hex;
  $('mugColorOpts').hidden=!(prod==='caneca'&&hex);$('mugPart').value=corParte;$('mugInk').value=corTinta;
  $('colorHint').textContent=prod==='caneca'?'Preserva o brilho do esmalte e as sombras da foto. “Só alça e interior” mantém o corpo branco para a estampa.'
    :'Preserva dobras, sombras e textura do tecido da foto. Cada produto lembra a sua cor.';
}
async function chooseColor(hex){
  const prod=prodOf(active);CORES[prod]=hex;store.set('cores',CORES);renderColorUI();if(hex)guiaMarca('cor');
  wrap.classList.add('loading');
  try{
    if(mode==='g'){const ok=await Garment.setTint(hex);if(!ok&&hex){CORES[prod]=null;store.set('cores',CORES);renderColorUI();toast('Cor indisponível neste cenário.');}else autoModo(hex);}
    else{pushColor(active);await Mug.refresh();}
  }finally{wrap.classList.remove('loading');}
}
$('colorSw').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;ripple(b,e);chooseColor(b.dataset.hex||null);});
let pickT=null;$('colorPick').addEventListener('input',e=>{clearTimeout(pickT);pickT=setTimeout(()=>chooseColor(e.target.value),140);});
$('mugPart').addEventListener('change',e=>{corParte=e.target.value;store.set('parte',corParte);pushColor(active);Mug.refresh();});
$('mugInk').addEventListener('change',e=>{corTinta=e.target.value;store.set('tinta',corTinta);pushColor(active);Mug.refresh();});

/* ---------- teclado ---------- */
document.addEventListener('keydown',e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)&&document.activeElement.type!=='range';
  if(e.key==='Escape'){
    if(gm.classList.contains('on')){closeGallery();return;}
    if(panel.classList.contains('open')){closePanel();return;}
    if(document.activeElement===searchInput){if(searchInput.value)clearSearch();else searchInput.blur();}
    return;
  }
  if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
  const nudge=mode==='g'&&Garment.sel();                     // com a estampa selecionada, as setas movem a arte
  if(e.key==='ArrowRight'&&!nudge){e.preventDefault();go(1);}
  else if(e.key==='ArrowLeft'&&!nudge){e.preventDefault();go(-1);}
  else if(e.key==='PageDown'){e.preventDefault();go(1);}
  else if(e.key==='PageUp'){e.preventDefault();go(-1);}
  else if(e.key==='/'){e.preventDefault();searchInput.focus();searchInput.select();}
  else if(e.key==='f'||e.key==='F')toggleFav();
  else if(e.key==='r'||e.key==='R')randomScene();
  else if(e.key==='g'||e.key==='G')gm.classList.contains('on')?closeGallery():openGallery();
  else if((e.key==='m'||e.key==='M')&&mode==='m')Mug.toggleMirror();
},true);

/* ---------- início ---------- */
(async()=>{
  Mug.init();buildSwatches();
  try{exG=await Garment.demo();Garment.setArt(exG);exM=await Mug.useDefault();}catch(e){console.error(e);}
  refreshArtChip();
  if(filt==='favoritos'&&!favs.size)filt='todos';
  let first=store.get('scene',ORDER[0]);if(!ORDER.includes(first))first=ORDER[0];
  active=first;renderChips();renderGrid();syncFmt();await load(first);
  guiaInicio();
})();

/* ---------- conta (js/conta.js, compartilhado com o Mockup 3D) ---------- */
function quandoConta(fn){if(window.AlmatieConta)fn(AlmatieConta);else addEventListener('almatie-conta',()=>fn(AlmatieConta),{once:true});}
quandoConta(C=>{
  C.marcarPreview(wrap);
  const btn=$('contaBtn'),txt=$('contaTxt');let pmAntes=null;
  const pinta=e=>{btn.hidden=!e.ligado;txt.textContent=e.usuario?e.plano.nome:'Entrar';btn.classList.toggle('logado',!!e.usuario);
    btn.title=e.usuario?`${e.usuario.email} · plano ${e.plano.nome}`:'Entrar ou criar conta';
    const pm=e.cobrar&&!e.admin;if(pm!==pmAntes){pmAntes=pm;renderGrid();}};
  btn.addEventListener('click',()=>C.abrir());
  C.on(pinta);pinta(C.estado());
});

/* ---------- barra de ações do celular ---------- */
function abrirCor(){if(mqDock.matches)openPanel();const cb=$('colorBox');requestAnimationFrame(()=>{cb.scrollIntoView({block:'start',behavior:'smooth'});cb.classList.remove('realce');void cb.offsetWidth;cb.classList.add('realce');});}
$('dock').addEventListener('click',e=>{const b=e.target.closest('[data-dk]');if(!b)return;ripple(b,e);
  ({arte:()=>$('artInput').click(),cor:abrirCor,ajustar:openPanel,share:shareImage,baixar:()=>doDownload()})[b.dataset.dk]();});

/* ---------- guia de primeiro uso: 3 passos que se marcam sozinhos ---------- */
const guia=$('guia');let guiaFeito=store.get('guiaFeito',{});
function guiaRender(){
  const n=['arte','cor','baixar'].filter(p=>guiaFeito[p]).length;
  guia.querySelectorAll('li').forEach(li=>{const ok=!!guiaFeito[li.dataset.p];li.classList.toggle('ok',ok);li.querySelector('i').textContent=ok?'✓':{arte:1,cor:2,baixar:3}[li.dataset.p];});
  const prox=guia.querySelector('li:not(.ok)');guia.querySelectorAll('li').forEach(li=>li.classList.toggle('now',li===prox));
  guia.style.setProperty('--prog',n/3);
  if(n===3){$('guiaF').textContent='Pronto! 🎉 Agora é só trocar de cenário e repetir. A sua arte vai junto.';}
}
function guiaPos(){                                     // no computador: faixa no rodapé do palco, sem cobrir o painel
  if(guia.hidden||mqDock.matches&&innerWidth<=760){guia.style.left=guia.style.width='';return;}
  const r=document.querySelector('.stage').getBoundingClientRect(),w=Math.min(r.width-24,660);guia.style.left=(r.left+(r.width-w)/2)+'px';guia.style.width=w+'px';
}
addEventListener('resize',guiaPos);
function guiaAbrir(){guia.hidden=false;document.body.classList.add('guia-on');guiaRender();guiaPos();}
function guiaFechar(){guia.hidden=true;document.body.classList.remove('guia-on');store.set('guiaVisto',1);}
function guiaInicio(){if(!store.get('guiaVisto',0))guiaAbrir();}
function guiaMarca(p){
  if(guiaFeito[p])return;guiaFeito[p]=1;store.set('guiaFeito',guiaFeito);
  if(guia.hidden)return;guiaRender();
  if(['arte','cor','baixar'].every(x=>guiaFeito[x]))setTimeout(guiaFechar,3800);
}
guia.addEventListener('click',e=>{const li=e.target.closest('li');if(!li)return;
  ({arte:()=>$('artInput').click(),cor:abrirCor,baixar:()=>mqDock.matches&&navigator.canShare?shareImage():doDownload()})[li.dataset.p]();});
$('guiaX').addEventListener('click',guiaFechar);
$('helpBtn').addEventListener('click',()=>guia.hidden?guiaAbrir():guiaFechar());
