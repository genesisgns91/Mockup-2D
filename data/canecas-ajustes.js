/* Ajustes de cenários de caneca feitos pelo admin (gerado automaticamente — não precisa editar à mão).
   CANECAS_NOVAS: cenários criados no admin. CANECAS_AJUSTES: mudanças nos cenários existentes
   (área da arte "mugs", cena separada do fundo → src aponta para o recorte PNG e fundoOriginal guarda a foto original). */
const CANECAS_NOVAS={};
const CANECAS_NOVAS_META={};
Object.assign(CANECAS_SCENES,CANECAS_NOVAS);Object.assign(CANECAS_META,CANECAS_NOVAS_META);
const CANECAS_AJUSTES={"pascoa1":{"v":1796239097503,"mugs":[{"cx":414,"R":179.5,"yTopC":603.5,"ryT":24,"yBotC":1070.3,"ryB":37.7,"rot":0,"half":0,"handle":-1,"env":{"top":[[259.5,594.4],[315.4,599.6],[387,603.2],[463.5,602.6],[531,597.7],[577.1,589.5],[592.4,585.1]],"bot":[[261.8,1052.6],[315.4,1064.1],[387,1069.9],[463.5,1068.8],[531,1061.2],[576.3,1046.6],[592.3,1030.7]]}},{"cx":849.1,"R":182,"yTopC":606.6,"ryT":21.8,"yBotC":1075.4,"ryB":38.9,"rot":-1.56,"half":1,"handle":1}]}};
for(const k in CANECAS_AJUSTES)if(CANECAS_SCENES[k])Object.assign(CANECAS_SCENES[k],CANECAS_AJUSTES[k]);
