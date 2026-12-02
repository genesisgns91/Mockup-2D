/* =====================================================================
   Worker de ASSINATURAS do Almatiê Art (Cloudflare Workers, plano gratuito)
   Worker NOVO e SEPARADO: não altera nenhum dos workers que você já usa em outros sites.

   Uma assinatura vale para o Mockup 2D e o Mockup 3D (mesmo Firebase, mesmo registro em assinantes/{uid}).

   Rotas
     GET  /             → "ok" (teste rápido)
     POST /assinar      → cria a assinatura no Mercado Pago e devolve o link de pagamento   (cliente logado)
     POST /cancelar     → cancela a assinatura do cliente no Mercado Pago                    (cliente logado)
     POST /webhook      → aviso do Mercado Pago; confere a assinatura digital e grava o plano no Firestore

   Configuração (Cloudflare → Workers → este worker → Settings → Variables and Secrets)
     Variáveis (texto):
       FIREBASE_PROJECT  mockup-2d
       SITE_URL          https://genesisgns91.github.io/Mockup-2D/
       ORIGENS           https://genesisgns91.github.io            (vários: separe por vírgula)
     Os PREÇOS e nomes dos planos vêm do próprio site (data/planos.js, editado no admin) — uma fonte só.
     Segredos (Secret):
       MP_ACCESS_TOKEN   Access Token do Mercado Pago (comece com o de TESTE)
       MP_WEBHOOK_SECRET "Assinatura secreta" dos Webhooks do Mercado Pago
       FIREBASE_SA       conteúdo inteiro do arquivo JSON da conta de serviço do Firebase
   ===================================================================== */

const MP = 'https://api.mercadopago.com';

export default {
  async fetch(req, env) {
    const url = new URL(req.url), cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (req.method === 'GET' && url.pathname === '/') return new Response('ok — assinaturas Almatiê Art', { headers: cors });
      if (req.method === 'POST' && url.pathname === '/webhook') return await webhook(req, env, url);
      if (req.method === 'POST' && url.pathname === '/assinar') return json(await assinar(req, env), 200, cors);
      if (req.method === 'POST' && url.pathname === '/cancelar') return json(await cancelar(req, env), 200, cors);
      return json({ erro: 'rota inexistente' }, 404, cors);
    } catch (e) {
      const st = e.status || 500;
      if (st >= 500) console.error(e && e.stack || e);
      return json({ erro: e.publico || 'Erro interno. Tente novamente em instantes.' }, st, cors);
    }
  },
};

/* ---------------- rotas ---------------- */
async function assinar(req, env) {
  const u = await usuarioDoToken(req, env);
  const { plano, voltar } = await req.json().catch(() => ({}));
  const cfg = await planosDoSite(env), P = cfg.planos && cfg.planos[plano];
  if (cfg.etapa < 2) throw falha(403, 'As assinaturas ainda não foram abertas.');
  if (!P || !(P.preco > 0)) throw falha(400, 'Plano inválido.');
  if (!u.email) throw falha(400, 'Sua conta precisa ter um e-mail.');
  const r = await mp(env, 'POST', '/preapproval', {
    reason: 'Almatiê Art ' + P.nome,
    external_reference: u.uid + '|' + plano,
    payer_email: u.email,
    back_url: voltaPara(env, voltar) + 'assinatura=ok',
    auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: P.preco, currency_id: 'BRL' },
    status: 'pending',
  });
  await gravarAssinante(env, u.uid, { plano, status: r.status || 'pending', mpId: r.id, email: u.email });
  return { url: r.init_point };
}

async function cancelar(req, env) {
  const u = await usuarioDoToken(req, env);
  const atual = await lerAssinante(env, u.uid);
  if (!atual || !atual.mpId) throw falha(404, 'Nenhuma assinatura encontrada.');
  const r = await mp(env, 'PUT', '/preapproval/' + atual.mpId, { status: 'cancelled' });
  await sincronizar(env, r);
  if (atual.status === 'authorized' && atual.proximaCobranca) await gravarAssinante(env, u.uid, { validoAte: atual.proximaCobranca }); // o período já pago continua valendo
  return { ok: true };
}

async function webhook(req, env, url) {
  const corpo = await req.json().catch(() => ({}));
  const tipo = corpo.type || url.searchParams.get('type') || corpo.topic || url.searchParams.get('topic') || '';
  const id = String((corpo.data && corpo.data.id) || url.searchParams.get('data.id') || url.searchParams.get('id') || '');
  if (!id) return new Response('sem id', { status: 200 });
  if (!(await assinaturaValida(req, env, url, id))) return new Response('assinatura inválida', { status: 401 });

  let pre = null;
  if (tipo.includes('preapproval') && !tipo.includes('authorized_payment')) pre = await mp(env, 'GET', '/preapproval/' + id);
  else if (tipo.includes('authorized_payment')) {               // cobrança mensal: busca a assinatura dona dela
    const pg = await mp(env, 'GET', '/authorized_payments/' + id);
    if (pg.preapproval_id) pre = await mp(env, 'GET', '/preapproval/' + pg.preapproval_id);
  }
  if (pre) await sincronizar(env, pre);
  return new Response('ok', { status: 200 });                    // 200 sempre que processou, para o MP não repetir
}

/* grava no Firestore o estado da assinatura que o Mercado Pago informou (fonte da verdade) */
async function sincronizar(env, pre) {
  const [uid, plano] = String(pre.external_reference || '').split('|');
  if (!uid || !plano) return;
  await gravarAssinante(env, uid, {
    plano, status: pre.status, mpId: pre.id,
    proximaCobranca: pre.next_payment_date || null,
    valor: pre.auto_recurring ? pre.auto_recurring.transaction_amount : null,
  });
}

/* volta para a página onde o cliente clicou em "Assinar" (Mockup 2D ou 3D), só se for um endereço permitido */
function voltaPara(env, voltar) {
  const ok = (env.ORIGENS || '').split(',').map((s) => s.trim()).filter(Boolean);
  let u = env.SITE_URL;
  try { const v = new URL(voltar); if (ok.includes(v.origin)) u = v.origin + v.pathname; } catch (e) { /* usa SITE_URL */ }
  return u + (u.includes('?') ? '&' : '?');
}

/* lê data/planos.js publicado no site (o admin edita; só quem tem acesso ao GitHub consegue mudar) */
let planosCache = null, planosAte = 0;
async function planosDoSite(env) {
  if (planosCache && Date.now() < planosAte) return planosCache;
  const r = await fetch(env.SITE_URL.replace(/[?#].*$/, '').replace(/\/?$/, '/') + 'data/planos.js?t=' + Date.now(), { cf: { cacheTtl: 0 } });
  const t = await r.text(), i = t.indexOf('{'), f = t.lastIndexOf('}');
  if (!r.ok || i < 0) throw falha(503, 'Não foi possível ler os planos do site.');
  planosCache = JSON.parse(t.slice(i, f + 1)); planosAte = Date.now() + 120e3;
  return planosCache;
}

/* ---------------- Mercado Pago ---------------- */
async function mp(env, metodo, caminho, corpo) {
  const r = await fetch(MP + caminho, {
    method: metodo,
    headers: { Authorization: 'Bearer ' + env.MP_ACCESS_TOKEN, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('MP', metodo, caminho, r.status, JSON.stringify(j)); throw falha(502, 'O Mercado Pago recusou a operação: ' + (j.message || r.status)); }
  return j;
}
/* confere o cabeçalho x-signature (HMAC SHA-256 com a assinatura secreta do painel de Webhooks) */
async function assinaturaValida(req, env, url, id) {
  if (!env.MP_WEBHOOK_SECRET) return false;
  const sig = req.headers.get('x-signature') || '', rid = req.headers.get('x-request-id') || '';
  const partes = Object.fromEntries(sig.split(',').map((p) => p.trim().split('=')));
  if (!partes.ts || !partes.v1) return false;
  const idAssinado = url.searchParams.get('data.id') || id;
  const manifesto = `id:${/^[a-z0-9]+$/i.test(idAssinado) ? idAssinado.toLowerCase() : idAssinado};` + (rid ? `request-id:${rid};` : '') + `ts:${partes.ts};`;
  const k = await crypto.subtle.importKey('raw', enc(env.MP_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const h = hex(await crypto.subtle.sign('HMAC', k, enc(manifesto)));
  return igual(h, partes.v1);
}

/* ---------------- Firebase: conferir o login do cliente ---------------- */
let jwksCache = null, jwksAte = 0;
async function usuarioDoToken(req, env) {
  const tk = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tk) throw falha(401, 'Entre na sua conta.');
  const [h64, p64, s64] = tk.split('.');
  const head = JSON.parse(dec(b64url(h64))), pay = JSON.parse(dec(b64url(p64)));
  const agora = Date.now() / 1000, proj = env.FIREBASE_PROJECT;
  if (head.alg !== 'RS256' || pay.aud !== proj || pay.iss !== 'https://securetoken.google.com/' + proj || pay.exp < agora || pay.iat > agora + 300 || !pay.sub)
    throw falha(401, 'Sessão expirada. Entre novamente.');
  if (!jwksCache || Date.now() > jwksAte) {
    const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
    jwksCache = (await r.json()).keys; jwksAte = Date.now() + 3600e3;
  }
  const jwk = jwksCache.find((k) => k.kid === head.kid);
  if (!jwk) { jwksCache = null; throw falha(401, 'Sessão expirada. Entre novamente.'); }
  const chave = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', chave, b64url(s64), enc(h64 + '.' + p64));
  if (!ok) throw falha(401, 'Sessão inválida.');
  return { uid: pay.sub, email: pay.email || '' };
}

/* ---------------- Firebase: gravar/ler com a conta de serviço (passa por cima das regras, só o worker pode) ---------------- */
let tokenGoogle = null, tokenAte = 0;
async function googleToken(env) {
  if (tokenGoogle && Date.now() < tokenAte) return tokenGoogle;
  const sa = JSON.parse(env.FIREBASE_SA), agora = Math.floor(Date.now() / 1000);
  const corpo = b64urlTxt(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64urlTxt(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600,
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const chave = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chave, enc(corpo)));
  const jwt = corpo + '.' + btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt });
  const j = await r.json(); if (!j.access_token) throw new Error('Google token: ' + JSON.stringify(j));
  tokenGoogle = j.access_token; tokenAte = Date.now() + 3000e3; return tokenGoogle;
}
const docUrl = (env, uid) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/assinantes/${encodeURIComponent(uid)}`;
async function gravarAssinante(env, uid, dados) {
  dados = { ...dados, atualizadoEm: new Date().toISOString() };
  const fields = {}, mask = [];
  for (const [k, v] of Object.entries(dados)) {
    mask.push('updateMask.fieldPaths=' + k);
    fields[k] = v == null ? { nullValue: null } : typeof v === 'number' ? { doubleValue: v } : { stringValue: String(v) };
  }
  const r = await fetch(docUrl(env, uid) + '?' + mask.join('&'), { method: 'PATCH', headers: { Authorization: 'Bearer ' + await googleToken(env), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('Firestore ' + r.status + ' ' + await r.text());
}
async function lerAssinante(env, uid) {
  const r = await fetch(docUrl(env, uid), { headers: { Authorization: 'Bearer ' + await googleToken(env) } });
  if (r.status === 404) return null;
  const j = await r.json(), o = {};
  for (const [k, v] of Object.entries(j.fields || {})) o[k] = v.stringValue ?? v.doubleValue ?? v.integerValue ?? null;
  return o;
}

/* ---------------- utilidades ---------------- */
function corsHeaders(req, env) {
  const o = req.headers.get('Origin') || '', ok = (env.ORIGENS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return { 'Access-Control-Allow-Origin': ok.includes(o) ? o : ok[0] || '', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', Vary: 'Origin' };
}
const json = (o, st, h) => new Response(JSON.stringify(o), { status: st, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });
const falha = (status, publico) => Object.assign(new Error(publico), { status, publico });
const enc = (s) => new TextEncoder().encode(s);
const dec = (u8) => new TextDecoder().decode(u8);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64urlTxt = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function igual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
