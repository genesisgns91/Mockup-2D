'use strict';
/* ===== CONFIGURAÇÃO DA ÁREA DO ADMINISTRADOR (só isto precisa ser editado) ===== */
window.ADMIN_CONFIG = {
  /* LOGIN. Enquanto "firebase" for null, o editor abre em MODO LOCAL (sem login).
     Isso é seguro: o editor não grava nada no site sozinho, ele só gera um ZIP no SEU computador,
     que você mesma envia ao GitHub. Para exigir login, cole aqui a configuração do app Web do Firebase
     (Console do Firebase > Configurações do projeto > Seus apps) e ative o login com Google em Authentication. */
  firebase: null,
  /* e-mails que podem entrar como administrador (quando o login estiver ativo) */
  admins: [],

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
