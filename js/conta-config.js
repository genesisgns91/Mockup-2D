'use strict';
/* =====================================================================
   CONTAS E ASSINATURAS — parte técnica (raramente muda).
   Os PLANOS, os limites e o "interruptor" das cobranças são editados no admin, botão "Planos e cobranças",
   que publica data/planos.js. Etapas:
     0  desligado          → o site funciona exatamente como hoje (sem login)
     1  contas, sem cobrar  → aparece "Entrar"; o uso é contado; ninguém é bloqueado
     2  cobrando            → limites, cenas ★ premium, marca d'água no grátis e botão "Assinar"
   Passo a passo de configuração: assinaturas/LEIA-ME.md
   ===================================================================== */
window.CONTA_CONFIG = Object.assign({
  /* Firebase do projeto mockup-2d (o mesmo do admin). Configuração pública por natureza, não é senha. */
  firebase: {
    apiKey: 'AIzaSyAbarXWsgcjo6SN2pD9Qq_SYr7ceMieNac',
    authDomain: 'mockup-2d.firebaseapp.com',
    projectId: 'mockup-2d',
    storageBucket: 'mockup-2d.firebasestorage.app',
    messagingSenderId: '60451665113',
    appId: '1:60451665113:web:0ab94bb8d824afc47f7ac8',
  },
  termos: 'termos.html',
  privacidade: 'privacidade.html',
  etapa: 0, worker: '', planoPadrao: 'gratis', marcaDagua: 'Almatiê Art', planos: {},
}, typeof PLANOS_CFG !== 'undefined' ? PLANOS_CFG : {});
CONTA_CONFIG.ligado = CONTA_CONFIG.etapa >= 1 && !!CONTA_CONFIG.planos[CONTA_CONFIG.planoPadrao];
CONTA_CONFIG.cobrar = CONTA_CONFIG.etapa >= 2 && CONTA_CONFIG.ligado;
