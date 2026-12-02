'use strict';
/* =====================================================================
   CONTAS E ASSINATURAS — parte técnica (raramente muda). COMPARTILHADO com o Mockup 3D.
   Os PLANOS, limites, marca d'água, modelos 3D premium e o "interruptor" das cobranças são editados
   no admin do 2D (botão "Planos e cobranças"), que publica data/planos.js. Etapas:
     0  desligado          → o site funciona como hoje (sem login)
     1  contas, sem cobrar  → aparece "Entrar"; o uso é contado; ninguém é bloqueado
     2  cobrando            → limites, conteúdo ★ premium, marca d'água no grátis e botão "Assinar"
   Passo a passo de configuração: assinaturas/LEIA-ME.md
   ===================================================================== */
(() => {
  /* endereço da pasta do Mockup 2D (funciona também quando o Mockup 3D carrega este arquivo) */
  const aqui = document.currentScript && document.currentScript.src ? new URL('..', document.currentScript.src).href : new URL('./', location.href).href;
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
    /* contas de administrador: acesso livre a tudo, sem limites, sem marca d'água e sem bloqueios.
       Vale ao entrar com o Google ou com o e-mail já confirmado. */
    admins: ['genesisgns@gmail.com'],
    termos: aqui + 'termos.html',
    privacidade: aqui + 'privacidade.html',
    base: aqui,
    etapa: 0, worker: '', planoPadrao: 'gratis', planos: {}, pro3d: [], premium3d: [],
  }, typeof PLANOS_CFG !== 'undefined' ? PLANOS_CFG : {});
  const C = window.CONTA_CONFIG;
  C.ligado = C.etapa >= 1 && !!C.planos[C.planoPadrao];
  C.cobrar = C.etapa >= 2 && C.ligado;
})();
