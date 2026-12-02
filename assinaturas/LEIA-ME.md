# Assinaturas do Almatiê Art — passo a passo

Tudo aqui usa só planos gratuitos, sem cadastrar cartão: **GitHub Pages**, **Firebase Spark** (login e banco de dados), **Cloudflare Workers Free** e **Mercado Pago** (que cobra uma taxa só sobre os pagamentos recebidos).

## Como funciona

```
Cliente no site ──login──▶ Firebase Auth
      │  conta o uso ───▶ Firestore: uso/{cliente}
      │  "Assinar" ─────▶ Worker (Cloudflare) ──cria assinatura──▶ Mercado Pago ──▶ página de pagamento
      │                                                                  │
      │  lê o plano ◀── Firestore: assinantes/{cliente} ◀──grava── Worker ◀── aviso (webhook)
```

- O **preço** que vale é o do admin (data/planos.js). O worker lê esse arquivo, então o cliente não consegue mudar o valor.
- O **plano pago** de cada cliente só pode ser gravado pelo worker. As regras do Firestore impedem que o cliente se dê um plano.
- A arte do cliente nunca sai do navegador dele.

## Visão geral das etapas

| Etapa (no admin, botão **Planos e cobranças**) | O que o cliente vê |
|---|---|
| **0 · Desligado** (hoje) | O site exatamente como está, sem login. |
| **1 · Contas, sem cobrar** | Botão "Entrar". Tudo liberado e grátis. Você já forma a base de clientes e vê o uso. |
| **2 · Cobrando** | Limites, cenas ★ premium, marca d'água no grátis e botão "Assinar". |

Você pode ir para a etapa 1 depois da Parte A. As partes B e C só são necessárias para a etapa 2.

---

## Parte A — Firebase (para a etapa 1)

O projeto **mockup-2d** já existe e o login (Google e e-mail/senha) já está ativo por causa do admin.

1. Acesse <https://console.firebase.google.com> e abra o projeto **mockup-2d**.
2. **Criar o banco de dados:** menu **Criação › Firestore Database › Criar banco de dados**.
   - Local: **southamerica-east1 (São Paulo)**.
   - Modo: **produção**.
   - O plano Spark (gratuito) é suficiente e não pede cartão.
3. **Regras:** na aba **Regras** do Firestore, apague o que estiver lá, cole o conteúdo de `assinaturas/firestore.rules` e clique em **Publicar**.
   - Se você já usa o Firestore desse projeto para outra coisa, não apague: junte as regras e peça minha ajuda.
4. **Domínio autorizado:** em **Authentication › Configurações › Domínios autorizados**, confira se `genesisgns91.github.io` está na lista. Se não estiver, clique em **Adicionar domínio**.
5. **Ligar a etapa 1:** no admin, abra **Planos e cobranças**, escolha **1 · Contas, sem cobrar**, clique em **Salvar** e depois em **Publicar no site**.
6. **Testar:**
   - Abra o site e clique em **Entrar**.
   - Crie uma conta e baixe um mockup.
   - No Firestore devem aparecer as coleções `usuarios` e `uso`.

---

## Parte B — Worker de assinaturas na Cloudflare (para a etapa 2)

> **Atualização:** se você já publicou o worker, cole de novo o `assinaturas/worker.js` atualizado (Editar código → Implantar). Agora ele devolve o cliente para a página onde clicou em "Assinar" (2D ou 3D). As variáveis e segredos continuam os mesmos.

Este é um worker **novo e separado**. Ele não mexe nos workers que você já usa em outros sites.

1. Acesse <https://dash.cloudflare.com>. Vá em **Workers e Pages › Criar › Criar Worker**.
2. Dê o nome `almatie-assinaturas` e clique em **Implantar**.
3. Clique em **Editar código**. Apague o exemplo, cole todo o conteúdo de `assinaturas/worker.js` e clique em **Implantar**.
4. Anote o endereço, que tem o formato `https://almatie-assinaturas.SEU-USUARIO.workers.dev`.
   - Ao abrir esse endereço no navegador, deve aparecer: `ok — assinaturas Almatiê Art`.
5. **Chave do Firebase para o worker gravar os planos:**
   1. No Firebase, abra **⚙ Configurações do projeto › Contas de serviço**.
   2. Clique em **Gerar nova chave privada**. Um arquivo `.json` é baixado.
   3. Trate esse arquivo como uma senha: não envie ao GitHub nem a ninguém.
6. No worker, abra **Configurações › Variáveis e segredos** e cadastre as **variáveis do tipo Texto**:

   | Nome | Valor |
   |---|---|
   | `FIREBASE_PROJECT` | `mockup-2d` |
   | `SITE_URL` | o endereço exato do site, por exemplo `https://genesisgns91.github.io/Mockup-2D/` |
   | `ORIGENS` | `https://genesisgns91.github.io` |

7. Ainda em **Variáveis e segredos**, cadastre os **segredos** (tipo **Segredo**):

   | Nome | Valor |
   |---|---|
   | `FIREBASE_SA` | todo o conteúdo do arquivo `.json` do passo 5. Abra-o no Bloco de Notas, copie tudo e cole. |
   | `MP_ACCESS_TOKEN` | vem da Parte C |
   | `MP_WEBHOOK_SECRET` | vem da Parte C |

8. No admin, em **Planos e cobranças**, cole o endereço do worker no campo **Endereço do worker de assinaturas**.

---

## Parte C — Mercado Pago

Primeiro faça tudo em **modo de teste**.

1. Acesse <https://www.mercadopago.com.br/developers> e entre com a sua conta. Abra **Suas integrações › Criar aplicação**.
   - Nome: "Almatiê Art Assinaturas".
   - Produto: **Assinaturas**.
   - Se você já tem uma aplicação para o outro site, crie outra. Assim as duas não se misturam.
2. **Contas de teste:** em **Suas integrações › (a aplicação) › Contas de teste**, crie um **Vendedor** e um **Comprador**.
   - Nas assinaturas, o pagamento de teste precisa ser feito com o **comprador de teste**.
   - O site cria a assinatura com o e-mail do cliente logado. Então, para testar, entre no site com o e-mail do comprador de teste.
3. **Credenciais de teste:**
   1. Entre no painel com o **vendedor de teste** (ou use **Credenciais de teste** da aplicação).
   2. Copie o **Access Token** (começa com `TEST-` ou `APP_USR-`).
   3. Cole no segredo `MP_ACCESS_TOKEN` do worker.
4. **Webhooks:** na aplicação, abra **Webhooks › Configurar notificações**.
   1. URL (modo de teste e de produção): `https://almatie-assinaturas.SEU-USUARIO.workers.dev/webhook`.
   2. Eventos: marque **Planos e assinaturas** (os dois: *subscription_preapproval* e *subscription_authorized_payment*).
   3. Clique em **Salvar**. Revele a **assinatura secreta** e cole no segredo `MP_WEBHOOK_SECRET` do worker.
5. **Teste completo:**
   1. No admin, coloque a etapa **2 · Cobrando**, salve e publique.
      - Se preferir que os clientes não vejam o teste, faça isso num horário de pouco movimento e volte para a etapa 1 depois.
   2. No site, entre com o e-mail do comprador de teste e abra **Planos › Assinar**.
   3. Pague com um **cartão de teste** do Mercado Pago (a lista fica em *Cartões de teste* na documentação).
   4. Ao voltar ao site, o plano deve ficar ativo em alguns segundos. No Firestore aparece `assinantes/{id}` com `status: authorized`.
   5. Em **Minha conta › Cancelar assinatura**, confira se cancela.
6. **Ir para produção:**
   1. Na aplicação, abra **Credenciais de produção** e ative-as. O Mercado Pago pede dados do negócio.
   2. Troque o segredo `MP_ACCESS_TOKEN` pelo Access Token de **produção**.
   3. Confira se a URL do webhook de **produção** está preenchida e se a assinatura secreta é a mesma.

---

## Antes de ligar a cobrança de verdade (checklist)

- [ ] Revisar e completar `termos.html` e `privacidade.html`.
  - Preencher nome ou razão social, CPF/CNPJ, e-mail e data, e apagar o aviso amarelo.
  - De preferência, pedir a revisão de um advogado.
- [ ] No admin, definir os planos: nomes, preços, limites e os textos dos cartões.
  - O Mercado Pago não aceita assinaturas abaixo de R$ 1,00.
- [ ] Marcar no admin as cenas ★ premium (botão ★ em cada miniatura).
- [ ] Fazer o teste completo da Parte C com as credenciais de teste.
- [ ] Trocar o Access Token pelo de produção.
- [ ] Etapa **2 · Cobrando** → Salvar → **Publicar no site**.

## Limites gratuitos que valem a pena conhecer

- **Firestore (Spark):** 50 mil leituras e 20 mil gravações por dia.
  - O site agrupa as contagens de uso para gravar pouco.
  - Cada cliente gasta poucas leituras por visita.
- **Cloudflare Workers Free:** 100 mil requisições por dia. O worker só é chamado para assinar, cancelar e receber os avisos do Mercado Pago.
- **Proteção:** os limites e a marca d'água são aplicados no navegador. Isso é o normal em sites estáticos de mockup e funciona para o uso comum. A cobrança e o plano de cada cliente são decididos no worker e no Mercado Pago, fora do alcance do cliente.

## Mockup 3D — a mesma assinatura

O Mockup 3D usa **os mesmos arquivos** do 2D, carregados direto do endereço do 2D:
`Mockup-2D/data/planos.js`, `Mockup-2D/js/conta-config.js` e `Mockup-2D/js/conta.js`. Por isso:

- uma conta e uma assinatura valem para os dois; o login feito num já vale no outro (mesmo endereço `genesisgns91.github.io`);
- os downloads **somam** nos dois (ex.: 10 por dia no grátis = 10 no total, 2D + 3D);
- tudo é configurado num lugar só: o admin do 2D, botão **Planos e cobranças** (inclusive quais **modelos 3D** são ★ premium);
- não há nada para configurar no Firebase, na Cloudflare ou no Mercado Pago só para o 3D.

O que conta como download no 3D: imagem, vídeo e gabarito (PDF/PNG, normal ou DTF). Vídeo só nos planos com "Vídeos (3D)" marcado.

**Ordem de publicação:** suba primeiro o Mockup 2D (os arquivos compartilhados) e depois o Mockup 3D.
Se o 3D abrir sem conseguir ler os arquivos do 2D, ele continua funcionando, só que sem login e liberado.

## Conta de administrador

`genesisgns@gmail.com` (em `js/conta-config.js`, lista `admins`) tem acesso livre a tudo, nos dois sites: sem limites,
sem marca d'água, conteúdo premium liberado e sem os bloqueios de botão direito / captura. Vale ao **entrar com o Google**
(ou com e-mail e senha, depois de confirmar o e-mail). Com as contas desligadas (etapa 0) não existe login, então os
bloqueios valem para todos.

## Marca d'água e proteção das imagens

- Planos com "Marca d'água": o texto (padrão **Almatiê**, 20 px numa imagem de 1080 px, a 5 mm da borda, canto inferior
  direito, letras translúcidas) vai em toda imagem e gabarito baixado, e também aparece por cima da pré-visualização.
  Em imagens maiores que 1080 px a marca cresce na mesma proporção, para parecer igual na tela. Nos gabaritos de impressão
  vale a medida real (20 px de tela ≈ 5,3 mm de altura). Tudo ajustável no admin.
- Proteção (nos dois sites): botão direito, arrastar imagens, Ctrl+S, imprimir e a tecla Print Screen ficam bloqueados.
  Importante: **nenhum site consegue impedir 100% a captura de tela** (print pelo celular, ferramenta de recorte, foto da
  tela). Por isso a marca também aparece na pré-visualização de quem tem marca no plano.
