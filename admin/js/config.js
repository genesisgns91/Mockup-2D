'use strict';
/* ===== CONFIGURAÇÃO DA ÁREA DO ADMINISTRADOR (só isto precisa ser editado) ===== */
window.ADMIN_CONFIG = {
  /* LOGIN (Firebase Authentication do projeto mockup-2d). Só os e-mails da lista "admins" entram,
     seja com Google ou com e-mail e senha. A configuração abaixo é pública por natureza (não é senha):
     quem protege é a lista de admins + o token do GitHub, que fica só no seu navegador.
     Para voltar ao modo local (sem login), troque firebase por null. */
  firebase: {
    apiKey: 'AIzaSyAbarXWsgcjo6SN2pD9Qq_SYr7ceMieNac',
    authDomain: 'mockup-2d.firebaseapp.com',
    projectId: 'mockup-2d',
    storageBucket: 'mockup-2d.firebasestorage.app',
    messagingSenderId: '60451665113',
    appId: '1:60451665113:web:0ab94bb8d824afc47f7ac8',
  },
  /* e-mails que podem entrar como administrador */
  admins: ['genesisgns@gmail.com'],

  /* PUBLICAÇÃO DIRETA: repositório onde o botão "Publicar no site" grava as alterações (GitHub Pages atualiza sozinho) */
  github: { owner: 'genesisgns91', repo: 'Mockup-2D', branch: 'main' },

  /* IA de texto (Groq): escreve o prompt ideal da foto. Usadas em rodízio; se uma falhar, tenta a próxima. */
  groq: [
    'https://certificados-groq-proxy.genesisgns.workers.dev/',
    'https://gns91-groq-proxy.genesisgns.workers.dev/',
    'https://forzion-gpt-proxy.genesisgns.workers.dev/',
    'https://mamoot-gpt-proxy.genesisgns.workers.dev/',
  ],
  /* IA de imagem (FLUX.1 schnell na Cloudflare): gera as fotos. Também em rodízio, distribuindo a cota gratuita. */
  flux: [
    'https://images-gns.genesisgns.workers.dev/',
    'https://images-art.almatie-stock.workers.dev/',
    'https://images-almatie.almatie-art.workers.dev/',
    'https://images-xiicarina.xiicarina.workers.dev/',
    'https://images-stock2.almatie-stock2.workers.dev/',
  ],

  /* cenários que o LEIA-ME aponta como prioritários (aparecem no filtro "Prioritários") */
  prioritarios: [1, 10, 14, 16, 17, 20, 30, 41, 65, 3, 8, 12, 15, 24, 46],
};
