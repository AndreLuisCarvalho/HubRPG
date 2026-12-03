// Poderes que o agente escolhe ao subir de NEX: os de classe e os gerais (qualquer classe pode
// escolher um poder geral no lugar de um de classe). Por enquanto só os do Sobrevivendo ao Horror
// (p. 14, 22, 26 e 33–36); o livro básico não está no site.
// Textos resumidos com as nossas palavras; o livro tem a versão completa.
//
// tipo:    'combatente' | 'especialista' | 'ocultista' | 'geral' | 'paranormal'
// paranormal: vem do Transcender; elemento e afinidade (o extra com afinidade no elemento)
// pre:     o pré-requisito como o livro escreve (só para mostrar)
// req:     o mesmo, para conferir na ficha: { atributos: { agi: 2 }, treinada: [...] (qualquer uma), nex }
// treina:  ao escolher, treina essa perícia; se já era treinada, ganha +2 nela
// efeitos: só o que muda números na ficha (regras.js): pvPorNex, peInicial, pePorDezNex, pericias

const p = (tipo, nome, texto, extra = {}) => ({ tipo, nome, texto, livro: 'sah', ...extra });

export const PODERES = {
  /* ---------- Combatente ---------- */
  apegoAngustiado: p('combatente', 'Apego Angustiado', 'Não fica inconsciente por estar morrendo, mas perde 2 de Sanidade a cada rodada que termina nessa condição.'),
  caminhoParaForca: p('combatente', 'Caminho para Força', 'Na ação sacrifício de uma perseguição, 1 PE para dar +1 dado extra aos outros. Na ação chamar atenção de uma cena de furtividade, 1 PE para que a visibilidade dos aliados caia −2 (em vez de −1).'),
  cienteDasCicatrizes: p('combatente', 'Ciente das Cicatrizes', 'Em testes para achar pistas ligadas a armas ou ferimentos (necropsia, arma amaldiçoada), usa Luta ou Pontaria no lugar da perícia.', { pre: 'Treinado em Luta ou Pontaria', req: { treinada: ['luta', 'pontaria'] } }),
  correriaDesesperada: p('combatente', 'Correria Desesperada', '+3m de deslocamento e +1 dado em testes de perícia para fugir numa perseguição.'),
  engolirOChoro: p('combatente', 'Engolir o Choro', 'Não sofre penalidades de condições em testes para fugir em perseguições nem em Furtividade.'),
  instintoDeFuga: p('combatente', 'Instinto de Fuga', 'Quando começa uma perseguição (ou algo parecido), recebe +2 em todos os testes de perícia para fugir durante a cena.', { pre: 'Treinado em Intuição', req: { treinada: ['intuicao'] } }),
  mochileiro: p('combatente', 'Mochileiro', 'Limite de carga +5 espaços e pode se beneficiar de uma vestimenta a mais.', { pre: 'Vig 2', req: { atributos: { vig: 2 } } }),
  paranoiaDefensiva: p('combatente', 'Paranoia Defensiva', '1x por cena, uma rodada e 3 PE: você e cada aliado presente escolhem +5 na Defesa contra o próximo ataque ou +5 num teste de perícia até o fim da cena.'),
  sacrificarOsJoelhos: p('combatente', 'Sacrificar os Joelhos', '1x por cena de perseguição, ao usar a ação esforço extra, 2 PE para passar automaticamente no teste.', { pre: 'Treinado em Atletismo', req: { treinada: ['atletismo'] } }),
  semTempoIrmao: p('combatente', 'Sem Tempo, Irmão', '1x por cena de investigação, na ação facilitar investigação, passa automaticamente ao ajudar, mas o mestre rola mais uma vez na tabela de eventos de investigação.'),
  valentao: p('combatente', 'Valentão', 'Usa Força no lugar de Presença em Intimidação. 1x por cena, 1 PE para assustar como ação livre.'),

  /* ---------- Especialista ---------- */
  acolherOTerror: p('especialista', 'Acolher o Terror', 'Pode se entregar ao medo uma vez a mais por sessão.'),
  contatosOportunos: p('especialista', 'Contatos Oportunos', 'Ação de interlúdio para chamar um aliado de um tipo à escolha, que acompanha até o fim da missão ou até ser dispensado. Um por vez.', { pre: 'Treinado em Crime', req: { treinada: ['crime'] } }),
  disfarceSutil: p('especialista', 'Disfarce Sutil', 'Ao se disfarçar com Enganação, 1 PE para fazer isso em uma ação completa e sem kit (com kit, +5 no teste).', { pre: 'Pre 2, treinado em Enganação', req: { atributos: { pre: 2 }, treinada: ['enganacao'] } }),
  esconderijoDesesperado: p('especialista', 'Esconderijo Desesperado', 'Sem penalidade em Furtividade por andar no deslocamento normal. Em furtividade, ao se esconder com sucesso, a visibilidade cai −2 (em vez de −1).'),
  especialistaDiletante: p('especialista', 'Especialista Diletante', 'Aprende um poder de outra classe (não de trilha nem paranormal) cujos pré-requisitos você cumpra.', { pre: 'NEX 30%', req: { nex: 30 } }),
  flashback: p('especialista', 'Flashback', 'Escolha uma origem que não seja a sua: você recebe o poder dela.'),
  leituraFria: p('especialista', 'Leitura Fria', '1x por interlúdio, observando alguém por alguns minutos, faz até três perguntas pessoais sobre ele. Cada uma que o mestre não responder dá 2 PE temporários até o fim da missão. Só NPCs, uma vez por pessoa.', { pre: 'Treinado em Intuição', req: { treinada: ['intuicao'] } }),
  maosFirmes: p('especialista', 'Mãos Firmes', 'Em Furtividade para se esconder ou numa ação discreta com um objeto, 2 PE para +1 dado.', { pre: 'Treinado em Furtividade', req: { treinada: ['furtividade'] } }),
  planoDeFuga: p('especialista', 'Plano de Fuga', 'Usa Intelecto no lugar de Força para criar obstáculos numa perseguição. 1x por cena, 2 PE para passar nessa ação sem testar.'),
  remoerMemorias: p('especialista', 'Remoer Memórias', '1x por cena, num teste de perícia de Intelecto ou Presença, 2 PE para trocar por um teste de Intelecto com DT 15.', { pre: 'Int 1', req: { atributos: { int: 1 } } }),
  resistirAPressao: p('especialista', 'Resistir à Pressão', '1x por cena de investigação, 5 PE: a urgência ganha uma rodada e, nela, todos (você também) recebem +2 em testes de perícia.', { pre: 'Treinado em Investigação', req: { treinada: ['investigacao'] } }),

  /* ---------- Ocultista ---------- */
  deixeOsSussurrosGuiarem: p('ocultista', 'Deixe os Sussurros Guiarem', '1x por cena, uma rodada e 2 PE: +2 em testes de perícia de investigação até o fim da cena. Enquanto ativo, cada falha num desses testes custa 1 de Sanidade.'),
  dominioEsoterico: p('ocultista', 'Domínio Esotérico', 'Ao conjurar, combina os efeitos de até dois catalisadores ritualísticos diferentes.', { pre: 'Int 3', req: { atributos: { int: 3 } } }),
  estalosMacabros: p('ocultista', 'Estalos Macabros', 'Numa ação para distrair alguém (em furtividade ou fintar em combate), 1 PE para usar Ocultismo no lugar da perícia. Contra pessoa ou animal, +5 no teste.'),
  minhaDorMeImpulsiona: p('ocultista', 'Minha Dor me Impulsiona', 'Em Acrobacia, Atletismo ou Furtividade, 1 PE para +1d6 no teste. Só com pelo menos 5 de dano sofrido nos PV.', { pre: 'Vig 2', req: { atributos: { vig: 2 } } }),
  nosOlhosDoMonstro: p('ocultista', 'Nos Olhos do Monstro', 'Numa cena com criatura paranormal, uma rodada e 3 PE encarando os olhos (ou o "rosto") dela: +5 em testes contra ela (exceto ataque) até o fim da cena.'),
  olharSinistro: p('ocultista', 'Olhar Sinistro', 'Usa Presença no lugar de Intelecto em Ocultismo e pode usar Ocultismo para coagir (como Intimidação).', { pre: 'Pre 1', req: { atributos: { pre: 1 } } }),
  sentidoPremonitorio: p('ocultista', 'Sentido Premonitório', '3 PE para ativar (1 PE por rodada para manter): sabe uma rodada antes quando a urgência acaba, se haverá evento de investigação e o que os inimigos farão em furtividade e perseguição. Não funciona em combate.'),
  sincroniaParanormal: p('ocultista', 'Sincronia Paranormal', 'Ação padrão e 2 PE (1 PE por rodada para manter): liga a mente de quem já sobreviveu ao paranormal com você, em alcance médio. A cada rodada distribui dados de bônus iguais à sua Presença para testes de Intelecto ou Presença.', { pre: 'Pre 2', req: { atributos: { pre: 2 } } }),
  tracadoConjuratorio: p('ocultista', 'Traçado Conjuratório', 'Ação completa e 1 PE para traçar um símbolo no chão (1,5m). Dentro dele, +2 em Ocultismo e em resistência e +2 na DT dos seus rituais, até o fim da cena.'),

  /* ---------- Gerais (qualquer classe) ---------- */
  acrobatico: p('geral', 'Acrobático', 'Treina Acrobacia (ou +2). Terreno difícil não reduz seu deslocamento nem impede investidas.', { pre: 'Agi 2', req: { atributos: { agi: 2 } }, treina: 'acrobacia' }),
  asDoVolante: p('geral', 'Ás do Volante', 'Treina Pilotagem (ou +2). 1x por rodada, quando o veículo que você pilota sofre dano, um teste de Pilotagem evita esse dano.', { pre: 'Agi 2', req: { atributos: { agi: 2 } }, treina: 'pilotagem' }),
  atletico: p('geral', 'Atlético', 'Treina Atletismo (ou +2) e recebe +3m de deslocamento.', { pre: 'For 2', req: { atributos: { for: 2 } }, treina: 'atletismo' }),
  atraente: p('geral', 'Atraente', '+5 em Artes, Diplomacia, Enganação e Intimidação contra quem possa se sentir atraído por você.', { pre: 'Pre 2', req: { atributos: { pre: 2 } } }),
  dedosAgeis: p('geral', 'Dedos Ágeis', 'Treina Crime (ou +2). Arromba com ação padrão, furta com ação livre (1x por rodada) e sabota com ação completa.', { pre: 'Agi 2', req: { atributos: { agi: 2 } }, treina: 'crime' }),
  detectorDeMentiras: p('geral', 'Detector de Mentiras', 'Treina Intuição (ou +2). Quem mente para você sofre −10 em Enganação.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'intuicao' }),
  especialistaEmEmergencias: p('geral', 'Especialista em Emergências', 'Treina Medicina (ou +2). Aplica cicatrizantes e medicamentos com ação de movimento e, 1x por rodada, saca um deles como ação livre.', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'medicina' }),
  estigmado: p('geral', 'Estigmado', 'Pode trocar dano mental de medo por perda de PV (ex.: 5 de dano mental viram 5 PV).'),
  focoEmPericia: p('geral', 'Foco em Perícia', 'Escolha uma perícia (exceto Luta e Pontaria): rola +1 dado nela. Pode ser escolhido de novo para outras.', { pre: 'Treinado na perícia' }),
  inventarioOrganizado: p('geral', 'Inventário Organizado', 'Soma o Intelecto no limite de espaços. Itens de 0,5 espaço ocupam 0,25.', { pre: 'Int 2', req: { atributos: { int: 2 } } }),
  informado: p('geral', 'Informado', 'Treina Atualidades (ou +2). Usa Atualidades no lugar de outra perícia para buscar informação, com aprovação do mestre.', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'atualidades' }),
  interrogador: p('geral', 'Interrogador', 'Treina Intimidação (ou +2). Coage com Intimidação como ação padrão, 1x por cena contra a mesma pessoa.', { pre: 'For 2', req: { atributos: { for: 2 } }, treina: 'intimidacao' }),
  mentirosoNato: p('geral', 'Mentiroso Nato', 'Treina Enganação (ou +2). A penalidade por mentiras implausíveis cai para −1 dado.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'enganacao' }),
  observador: p('geral', 'Observador', 'Treina Investigação (ou +2) e soma o Intelecto em Intuição.', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'investigacao' }),
  paiDePet: p('geral', 'Pai de Pet', 'Treina Adestramento (ou +2). Tem um animal de estimação: um aliado que dá +2 em duas perícias à escolha (exceto Luta e Pontaria, com aprovação do mestre).', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'adestramento' }),
  palavrasDeDevocao: p('geral', 'Palavras de Devoção', 'Treina Religião (ou +2). 1x por cena, 3 PE e uma ação completa para orar com até o dobro da sua Presença em pessoas: todos recebem resistência a dano mental 5 até o fim da cena.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'religiao' }),
  parceiro: p('geral', 'Parceiro', 'Tem um parceiro: um aliado de um tipo à escolha que obedece suas ordens. Se ele morrer ou for embora, gaste uma folga da Ordem para ter outro.', { pre: 'Treinado em Diplomacia, NEX 30%', req: { treinada: ['diplomacia'], nex: 30 } }),
  pensamentoTatico: p('geral', 'Pensamento Tático', 'Treina Tática (ou +2). Ao passar em Tática para analisar o terreno, você e os aliados em alcance médio ganham uma ação de movimento extra na 1ª rodada do próximo combate ali (até o fim do dia).', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'tatica' }),
  personalidadeEsoterica: p('geral', 'Personalidade Esotérica', '+3 PE e treina Ocultismo (ou +2).', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'ocultismo', efeitos: { peInicial: 3 } }),
  persuasivo: p('geral', 'Persuasivo', 'Treina Diplomacia (ou +2). A penalidade por pedir coisas custosas ou perigosas diminui em 5.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'diplomacia' }),
  pesquisadorCientifico: p('geral', 'Pesquisador Científico', 'Treina Ciências (ou +2). Usa Ciências no lugar de Ocultismo e de Sobrevivência para identificar criaturas e animais.', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'ciencias' }),
  proativo: p('geral', 'Proativo', 'Treina Iniciativa (ou +2). Se tirar 19 ou 20 em algum dado da Iniciativa, ganha uma ação padrão extra no primeiro turno.', { pre: 'Agi 2', req: { atributos: { agi: 2 } }, treina: 'iniciativa' }),
  provisoesDeEmergencia: p('geral', 'Provisões de Emergência', '1x por missão, numa ação de interlúdio, pega no seu esconderijo equipamento equivalente à sua patente do início da missão (como uma nova preparação).'),
  racionalidadeInflexivel: p('geral', 'Racionalidade Inflexível', 'Usa Intelecto no lugar de Presença em Vontade e para calcular os PE.', { pre: 'Int 3', req: { atributos: { int: 3 } } }),
  ratoDeComputador: p('geral', 'Rato de Computador', 'Treina Tecnologia (ou +2). Hackeia, acha arquivos ou opera aparelhos com ação completa. 1x por cena de investigação, com um computador, procura pistas com Tecnologia sem gastar a rodada.', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'tecnologia' }),
  respostaRapida: p('geral', 'Resposta Rápida', 'Treina Reflexos (ou +2). Ao falhar em Percepção para não ficar desprevenido, 2 PE para rolar de novo com Reflexos.', { pre: 'Agi 2', req: { atributos: { agi: 2 } }, treina: 'reflexos' }),
  talentoso: p('geral', 'Talentoso', 'Treina Artes (ou +2). Ao impressionar com Artes, o bônus que dá em outras perícias sobe +1 a cada 5 pontos acima da DT.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'artes' }),
  teimosiaObstinada: p('geral', 'Teimosia Obstinada', 'Treina Vontade (ou +2). Contra condição mental ou tentativa de mudar sua atitude, 2 PE para +5 em Vontade.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'vontade' }),
  tenacidade: p('geral', 'Tenacidade', 'Treina Fortitude (ou +2). Morrendo mas consciente, faz Fortitude (DT 20, +10 por teste anterior na cena) como ação livre; se passar, sai do morrendo.', { pre: 'Vig 2', req: { atributos: { vig: 2 } }, treina: 'fortitude' }),
  sentidosAgucados: p('geral', 'Sentidos Aguçados', 'Treina Percepção (ou +2). Não fica desprevenido contra quem não vê e rola mais uma vez a chance de falha por camuflagem.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, treina: 'percepcao' }),
  sobrevivencialista: p('geral', 'Sobrevivencialista', 'Treina Sobrevivência (ou +2). +2 para resistir a efeitos de clima; terreno difícil natural não reduz o deslocamento nem impede investidas.', { pre: 'Int 2', req: { atributos: { int: 2 } }, treina: 'sobrevivencia' }),
  sorrateiro: p('geral', 'Sorrateiro', 'Treina Furtividade (ou +2). Não sofre penalidade por andar normalmente escondido nem por seguir alguém sem esconderijos.', { pre: 'Agi 2', req: { atributos: { agi: 2 } }, treina: 'furtividade' }),
  vitalidadeReforcada: p('geral', 'Vitalidade Reforçada', '+1 PV para cada 5% de NEX e +2 em Fortitude.', { pre: 'Vig 2', req: { atributos: { vig: 2 } }, efeitos: { pvPorNex: 1, pericias: { fortitude: 2 } } }),
  /* ---------- Paranormais (Tabela 1.6, p. 46–47): recebidos com o Transcender ---------- */
  espreitarDaBesta: p('paranormal', 'Espreitar da Besta', '+5 em Furtividade. Em perseguição, como caçador, usa Furtividade no lugar de Atletismo. Em furtividade, ações discretas não sofrem −1 dado.', { elemento: 'san', afinidade: 'O bônus em Furtividade sobe para +10.' }),
  instintosSanguinarios: p('paranormal', 'Instintos Sanguinários', 'Visão no escuro e faro.', { elemento: 'san', afinidade: 'Não fica desprevenido ao ser flanqueado e recebe +5 em resistência contra armadilhas.' }),
  anteciparVitalidade: p('paranormal', 'Antecipar Vitalidade', 'Num teste, acumula uma carga de antecipação para somar +1 dado (máximo de cargas igual ao Vigor). Na próxima ação de interlúdio dormir, em vez de recuperar PV, perde 1 carga por PV que recuperaria.', { elemento: 'mor', afinidade: 'O limite de cargas sobe +2 e você perde 2 cargas por ação de dormir.' }),
  auraDePavor: p('paranormal', 'Aura de Pavor', '2 PE e ação de movimento: uma pessoa ou animal em alcance médio fica apavorado (Vontade DT Pre reduz para abalado) até o fim da cena ou até se afastar. Uma vez por dia por alvo.', { elemento: 'mor', afinidade: 'DT +5 e afeta quaisquer pessoas ou animais escolhidos no alcance.' }),
  absorverConhecimento: p('paranormal', 'Absorver Conhecimento', 'Empunhando uma fonte de conhecimento escrito, 1 PE e ação completa para fazer uma pergunta: se a resposta estiver lá, você a obtém. Com a ação de interlúdio ler, o dado de bônus sobe um passo.', { elemento: 'con', afinidade: 'Rituais de Conhecimento que têm 1 pessoa como alvo custam −1 PE se você tocar o alvo.' }),
  apatiaHerege: p('paranormal', 'Apatia Herege', 'Num teste contra condição de medo, 2 PE para rolar de novo (fica com o segundo).', { elemento: 'con', pre: 'Conhecimento 1', afinidade: 'Pode usar depois de saber se passou e fica com o melhor resultado.' }),
  conexaoEmpatica: p('paranormal', 'Conexão Empática', 'Ação completa e 2 PE tocando um objeto elétrico ligado: até o fim da cena você conversa com ele como se fosse senciente (Diplomacia; ele lembra do que tem registrado).', { elemento: 'ene', pre: 'Energia 1', afinidade: '+5 em testes de perícia de Intelecto ou Presença com o objeto.' }),
  valerSeDoCaos: p('paranormal', 'Valer-se do Caos', 'Num teste, pode tentar controlar o caos: +1 dado (de outra cor). Se falhar, ou se esse dado der 5 ou menos, perde 1d4 de Sanidade.', { elemento: 'ene', afinidade: 'Só perde Sanidade se falhar ou se o dado extra der 1 ou 2.' }),

  vontadeInabalavel: p('geral', 'Vontade Inabalável', '+1 PE para cada 10% de NEX e +2 em Vontade.', { pre: 'Pre 2', req: { atributos: { pre: 2 } }, efeitos: { pePorDezNex: 1, pericias: { vontade: 2 } } }),
};

export const TIPOS_DE_PODER = {
  combatente: 'Combatente', especialista: 'Especialista', ocultista: 'Ocultista', geral: 'Geral', paranormal: 'Paranormal',
};

// Poderes que a classe pode escolher: os dela, os gerais e os paranormais (Transcender), em ordem alfabética
export const poderesDaClasse = (classe) =>
  Object.entries(PODERES)
    .filter(([, poder]) => poder.tipo === classe || poder.tipo === 'geral' || poder.tipo === 'paranormal')
    .sort(([, a], [, b]) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(([id, poder]) => ({ id, ...poder }));
