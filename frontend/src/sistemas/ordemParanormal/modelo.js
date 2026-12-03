// Tudo que EXISTE no sistema. Para ajustar uma regra, é aqui.

export const ATRIBUTOS = [
  { id: 'agi', nome: 'Agilidade', sigla: 'AGI' },
  { id: 'for', nome: 'Força', sigla: 'FOR' },
  { id: 'int', nome: 'Intelecto', sigla: 'INT' },
  { id: 'pre', nome: 'Presença', sigla: 'PRE' },
  { id: 'vig', nome: 'Vigor', sigla: 'VIG' },
];

export const ATRIBUTO_MIN = 0;
export const ATRIBUTO_MAX = 5;

// "porNex" = quanto ganha a cada NEX depois do primeiro (5%)
// "icone" = desenho SVG (atributo "d" de um <path>) usado na criação de ficha
export const CLASSES = {
  combatente: {
    nome: 'Combatente',
    descricao: 'Linha de frente',
    icone: 'M5 19 19 5M14 5h5v5M5 14l5 5M3 21l3-3',
    pv: { inicial: 20, porNex: 4 }, pe: { inicial: 2, porNex: 2 }, san: { inicial: 12, porNex: 3 },
    // O que a classe já sabe usar (quadro "Características" de cada classe; Combatente: p. 25)
    proficiencias: { armas: ['simples', 'taticas'], protecoes: ['leve'] },
  },
  especialista: {
    nome: 'Especialista',
    descricao: 'Perícias e versatilidade',
    icone: 'M11 5a6 6 0 1 0 0 12a6 6 0 1 0 0-12M20 20l-4.5-4.5',
    pv: { inicial: 16, porNex: 3 }, pe: { inicial: 3, porNex: 3 }, san: { inicial: 16, porNex: 4 },
    proficiencias: { armas: ['simples'], protecoes: ['leve'] },
  },
  ocultista: {
    nome: 'Ocultista',
    descricao: 'Rituais do Outro Lado',
    icone: 'M12 3 20 18H4ZM12 10.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5',
    pv: { inicial: 12, porNex: 2 }, pe: { inicial: 4, porNex: 4 }, san: { inicial: 20, porNex: 5 },
    proficiencias: { armas: ['simples'], protecoes: [] },
  },
  // Sobrevivendo ao Horror (p. 30–32): pessoa comum, sem NEX. Sobe por estágio (1 a 5), um a cada
  // fim de missão, e não é equilibrada com as outras de propósito.
  sobrevivente: {
    livro: 'sah',
    nome: 'Sobrevivente',
    descricao: 'Pessoa comum',
    icone: 'M12 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6M6 21v-4a6 6 0 0 1 12 0v4M9 21v-3M15 21v-3',
    estagios: true,
    pv: { inicial: 8, porEstagio: 2 }, pe: { inicial: 2, porEstagio: 1 }, san: { inicial: 8, porEstagio: 2 },
    proficiencias: { armas: ['simples'], protecoes: [] },
  },
};

// Estágios do sobrevivente e o que cada um traz (Tabela 1.2). O limite de PE é sempre 1.
export const ESTAGIOS = [1, 2, 3, 4, 5];

export const HABILIDADES_SOBREVIVENTE = [
  { estagio: 1, nome: 'Empenho', texto: 'Num teste de perícia, pode gastar 1 PE para receber +2. Compensa a falta de treino com dedicação.' },
  { estagio: 2, nome: 'Trilha', texto: 'Escolhe uma trilha de sobrevivente (Durão, Esperto ou Esotérico) e recebe o primeiro poder dela.' },
  { estagio: 3, nome: 'Aumento de Atributo', texto: '+1 num atributo à escolha (pode passar de 3). Vigor aumenta os PV, Presença os PE e Intelecto dá uma perícia treinada a mais. Ajuste no círculo de atributos.' },
  { estagio: 4, nome: 'Trilha', texto: 'Recebe o segundo (e último) poder da trilha.' },
  { estagio: 5, nome: 'Cicatrizado', texto: 'Ganha um trauma de um tipo de perigo paranormal de um elemento (ex.: Sangue): −1 dado nos testes de resistência contra ele. 1x por sessão, como reação, pode sacrificar 1 PV permanente para ignorar um dano mental ou gasto de PE, ou 1 PE permanente para reduzir um dano físico à metade.' },
];

// Treinamento Especial (p. 32): o mestre decide que o sobrevivente foi acolhido pela Ordem.
// Ele vira NEX 5% da classe escolhida, mantém o que tinha e soma isto:
export const TREINAMENTO_ESPECIAL = {
  combatente: { pv: 8, pe: 0, san: 0, texto: 'Perícias: Fortitude ou Reflexos, e Luta ou Pontaria. Proficiências: armas táticas e proteções leves. Habilidade: Ataque Especial.' },
  especialista: { pv: 4, pe: 1, san: 4, texto: 'Perícias: seis à escolha. Proficiência: proteções leves. Habilidades: Eclético e Perito.' },
  ocultista: { pv: 0, pe: 2, san: 8, texto: 'Perícias: Ocultismo, Vontade e mais duas à escolha. Habilidade: Escolhido pelo Outro Lado.' },
};

// Nomes curtos para mostrar as proficiências
export const NOMES_PROFICIENCIA = {
  simples: 'Armas simples', taticas: 'Armas táticas', pesadas: 'Armas pesadas',
  leve: 'Proteções leves', pesada: 'Proteções pesadas',
};

// Proteções vestidas (livro p. 62). A escolhida vai na ficha e já mexe nos números.
// Escudo soma com uma proteção e, para proficiência, conta como proteção pesada.
export const PROTECOES = {
  leve: {
    nome: 'Proteção leve', defesa: 5, categoria: 1, espacos: 2,
    descricao: 'Jaqueta de couro pesada ou colete de kevlar.',
  },
  pesada: {
    nome: 'Proteção pesada', defesa: 10, categoria: 2, espacos: 5,
    rd: 2, penalidadeCarga: 5,
    descricao: 'Capacete, ombreiras, joelheiras e colete de kevlar. RD 2 a balístico, corte, impacto e perfuração; −5 em Acrobacia, Crime e Furtividade.',
  },
};
export const ESCUDO = {
  nome: 'Escudo', defesa: 2, categoria: 1, espacos: 2,
  descricao: 'Empunhado numa mão. A Defesa dele soma com a de uma proteção.',
};

// 5%, 10%, ..., 95%, 99%
export const NEX = [...Array.from({ length: 19 }, (_, i) => (i + 1) * 5), 99];

export const GRAUS = {
  destreinado: { nome: 'Destreinado', bonus: 0 },
  treinado:    { nome: 'Treinado',    bonus: 5 },
  veterano:    { nome: 'Veterano',    bonus: 10 },
  expert:      { nome: 'Expert',      bonus: 15 },
};

// kit: sem o kit adequado, o teste sofre −5
export const PERICIAS = [
  { id: 'acrobacia', nome: 'Acrobacia', atributo: 'agi', carga: true },
  { id: 'adestramento', nome: 'Adestramento', atributo: 'pre', somenteTreinada: true },
  { id: 'artes', nome: 'Artes', atributo: 'pre', somenteTreinada: true },
  { id: 'atletismo', nome: 'Atletismo', atributo: 'for' },
  { id: 'atualidades', nome: 'Atualidades', atributo: 'int' },
  { id: 'ciencias', nome: 'Ciências', atributo: 'int', somenteTreinada: true },
  { id: 'crime', nome: 'Crime', atributo: 'agi', somenteTreinada: true, carga: true, kit: true },
  { id: 'diplomacia', nome: 'Diplomacia', atributo: 'pre' },
  { id: 'enganacao', nome: 'Enganação', atributo: 'pre', kit: true },
  { id: 'fortitude', nome: 'Fortitude', atributo: 'vig' },
  { id: 'furtividade', nome: 'Furtividade', atributo: 'agi', carga: true },
  { id: 'iniciativa', nome: 'Iniciativa', atributo: 'agi' },
  { id: 'intimidacao', nome: 'Intimidação', atributo: 'pre' },
  { id: 'intuicao', nome: 'Intuição', atributo: 'pre' },
  { id: 'investigacao', nome: 'Investigação', atributo: 'int' },
  { id: 'luta', nome: 'Luta', atributo: 'for' },
  { id: 'medicina', nome: 'Medicina', atributo: 'int', kit: true },
  { id: 'ocultismo', nome: 'Ocultismo', atributo: 'int', somenteTreinada: true },
  { id: 'percepcao', nome: 'Percepção', atributo: 'pre' },
  { id: 'pilotagem', nome: 'Pilotagem', atributo: 'agi', somenteTreinada: true },
  { id: 'pontaria', nome: 'Pontaria', atributo: 'agi' },
  { id: 'profissao', nome: 'Profissão', atributo: 'int', somenteTreinada: true },
  { id: 'reflexos', nome: 'Reflexos', atributo: 'agi' },
  { id: 'religiao', nome: 'Religião', atributo: 'pre', somenteTreinada: true },
  { id: 'sobrevivencia', nome: 'Sobrevivência', atributo: 'int' },
  { id: 'tatica', nome: 'Tática', atributo: 'int', somenteTreinada: true },
  { id: 'tecnologia', nome: 'Tecnologia', atributo: 'int', somenteTreinada: true, kit: true },
  { id: 'vontade', nome: 'Vontade', atributo: 'pre' },
];

/* ---------- Origens (livro p. 16–21) ----------
   pericias: as duas perícias que a origem treina
   poder:    o poder exclusivo da origem
   efeitos:  só o que muda números na ficha (calculado em regras.js)
     pvPorNex / sanPorNex   +1 a cada 5% de NEX
     pvInicial              PV extra fixo (Mergulhador)
     peInicial              PE extra no início
     pePorNexImpar          PE extra a cada NEX ímpar (15%, 25%…)
     limitePe               aumenta o limite de PE por turno
     defesa                 bônus na Defesa
     sanInicialMetade       começa com metade da SAN inicial da classe */
export const ORIGENS = {
  academico: {
    nome: 'Acadêmico', pericias: ['ciencias', 'investigacao'],
    poder: { nome: 'Saber é Poder', descricao: 'Quando faz um teste usando Intelecto, pode gastar 2 PE para receber +5 nesse teste.' },
  },
  agenteDeSaude: {
    nome: 'Agente de Saúde', pericias: ['intuicao', 'medicina'],
    poder: { nome: 'Técnica Medicinal', descricao: 'Sempre que cura um personagem, adiciona seu Intelecto no total de PV curados.' },
  },
  amnesico: {
    nome: 'Amnésico', pericias: [],
    poder: { nome: 'Vislumbres do Passado', descricao: 'Perícias: duas à escolha do mestre. Uma vez por sessão, pode fazer um teste de Intelecto (DT 10) para reconhecer pessoas ou lugares familiares. Se passar, recebe 1d4 PE temporários e, a critério do mestre, uma informação útil.' },
  },
  artista: {
    nome: 'Artista', pericias: ['artes', 'enganacao'],
    poder: { nome: 'Magnum Opus', descricao: 'Uma vez por missão, determina que um personagem numa cena de interação o reconhece. Recebe +5 em testes de Presença e de perícias de Presença contra ele.' },
  },
  atleta: {
    nome: 'Atleta', pericias: ['acrobacia', 'atletismo'],
    poder: { nome: '110%', descricao: 'Em testes de perícia de Força ou Agilidade (exceto Luta e Pontaria), pode gastar 2 PE para receber +5.' },
  },
  chef: {
    nome: 'Chef', pericias: ['fortitude', 'profissao'],
    poder: { nome: 'Ingrediente Secreto', descricao: 'Profissão (cozinheiro). Em interlúdio, pode cozinhar um prato especial: você e quem se alimentar recebem o benefício de dois pratos.' },
  },
  criminoso: {
    nome: 'Criminoso', pericias: ['crime', 'furtividade'],
    poder: { nome: 'O Crime Compensa', descricao: 'No fim de uma missão, escolha um item encontrado nela. Na próxima missão, pode incluí-lo no inventário sem contar no limite de itens por patente.' },
  },
  cultistaArrependido: {
    nome: 'Cultista Arrependido', pericias: ['ocultismo', 'religiao'],
    poder: { nome: 'Traços do Outro Lado', descricao: 'Possui um poder paranormal à sua escolha, porém começa o jogo com metade da Sanidade normal da classe.' },
    efeitos: { sanInicialMetade: true },
  },
  desgarrado: {
    nome: 'Desgarrado', pericias: ['fortitude', 'sobrevivencia'],
    poder: { nome: 'Calejado', descricao: 'Recebe +1 PV para cada 5% de NEX.' },
    efeitos: { pvPorNex: 1 },
  },
  engenheiro: {
    nome: 'Engenheiro', pericias: ['profissao', 'tecnologia'],
    poder: { nome: 'Ferramenta Favorita', descricao: 'Um item à sua escolha (exceto armas) conta como uma categoria abaixo.' },
  },
  executivo: {
    nome: 'Executivo', pericias: ['diplomacia', 'profissao'],
    poder: { nome: 'Processo Otimizado', descricao: 'Em testes estendidos ou para revisar documentos, pode gastar 2 PE para receber +5.' },
  },
  investigador: {
    nome: 'Investigador', pericias: ['investigacao', 'percepcao'],
    poder: { nome: 'Faro para Pistas', descricao: 'Uma vez por cena, ao procurar pistas, pode gastar 1 PE para receber +5 no teste.' },
  },
  lutador: {
    nome: 'Lutador', pericias: ['luta', 'reflexos'],
    poder: { nome: 'Mão Pesada', descricao: 'Recebe +2 em rolagens de dano com ataques corpo a corpo.' },
  },
  magnata: {
    nome: 'Magnata', pericias: ['diplomacia', 'pilotagem'],
    poder: { nome: 'Patrocinador da Ordem', descricao: 'Seu limite de crédito é sempre considerado um acima do atual.' },
  },
  mercenario: {
    nome: 'Mercenário', pericias: ['iniciativa', 'intimidacao'],
    poder: { nome: 'Posição de Combate', descricao: 'No primeiro turno de cada cena de ação, pode gastar 2 PE para receber uma ação de movimento adicional.' },
  },
  militar: {
    nome: 'Militar', pericias: ['pontaria', 'tatica'],
    poder: { nome: 'Para Bellum', descricao: 'Recebe +2 em rolagens de dano com armas de fogo.' },
  },
  operario: {
    nome: 'Operário', pericias: ['fortitude', 'profissao'],
    poder: { nome: 'Ferramenta de Trabalho', descricao: 'Escolha uma arma simples ou tática usável como ferramenta. Sabe usá-la e recebe +1 em testes de ataque, rolagens de dano e margem de ameaça com ela.' },
  },
  policial: {
    nome: 'Policial', pericias: ['percepcao', 'pontaria'],
    poder: { nome: 'Patrulha', descricao: 'Recebe +2 em Defesa.' },
    efeitos: { defesa: 2 },
  },
  religioso: {
    nome: 'Religioso', pericias: ['religiao', 'vontade'],
    poder: { nome: 'Acalentar', descricao: 'Recebe +5 em testes de Religião para acalmar. Quem você acalma recupera 1d6 + sua Presença de Sanidade.' },
  },
  servidorPublico: {
    nome: 'Servidor Público', pericias: ['intuicao', 'vontade'],
    poder: { nome: 'Espírito Cívico', descricao: 'Ao fazer um teste para ajudar, pode gastar 1 PE para aumentar o bônus concedido em +2.' },
  },
  teoricoDaConspiracao: {
    nome: 'Teórico da Conspiração', pericias: ['investigacao', 'ocultismo'],
    poder: { nome: 'Eu Já Sabia', descricao: 'Recebe resistência a dano mental igual ao seu Intelecto.' },
  },
  ti: {
    nome: 'T.I.', pericias: ['investigacao', 'tecnologia'],
    poder: { nome: 'Motor de Busca', descricao: 'Com acesso à internet e a critério do mestre, pode gastar 2 PE para substituir um teste de perícia por um de Tecnologia.' },
  },
  trabalhadorRural: {
    nome: 'Trabalhador Rural', pericias: ['adestramento', 'sobrevivencia'],
    poder: { nome: 'Desbravador', descricao: 'Em testes de Adestramento ou Sobrevivência, pode gastar 2 PE para receber +5. Não sofre penalidade de deslocamento por terreno difícil.' },
  },
  trambiqueiro: {
    nome: 'Trambiqueiro', pericias: ['crime', 'enganacao'],
    poder: { nome: 'Impostor', descricao: 'Uma vez por cena, pode gastar 2 PE para substituir um teste de perícia por um de Enganação.' },
  },
  universitario: {
    nome: 'Universitário', pericias: ['atualidades', 'investigacao'],
    poder: { nome: 'Dedicação', descricao: 'Recebe +1 PE e +1 PE a cada NEX ímpar (15%, 25%…). Seu limite de PE por turno aumenta em 1.' },
    efeitos: { peInicial: 1, pePorNexImpar: 1, limitePe: 1 },
  },
  vitima: {
    nome: 'Vítima', pericias: ['reflexos', 'vontade'],
    poder: { nome: 'Cicatrizes Psicológicas', descricao: 'Recebe +1 de Sanidade para cada 5% de NEX.' },
    efeitos: { sanPorNex: 1 },
  },

  /* ---------- Sobrevivendo ao Horror (p. 7–13): livro: 'sah' mostra o selo "SaH" ---------- */
  amigoDosAnimais: {
    livro: 'sah', nome: 'Amigo dos Animais', pericias: ['adestramento', 'percepcao'],
    poder: { nome: 'Companheiro Animal', descricao: 'Entende intenções e sentimentos de animais e pode usar Adestramento para mudar a atitude deles. Tem um animal companheiro: aliado que dá +2 numa perícia à escolha (aprovada pelo mestre). No NEX 35% ele também dá o bônus de um tipo de aliado à escolha e, no NEX 70%, a habilidade desse tipo. Se ele morrer, você perde 10 de Sanidade permanentemente e fica perturbado até o fim da cena.' },
  },
  astronauta: {
    livro: 'sah', nome: 'Astronauta', pericias: ['ciencias', 'fortitude'],
    poder: { nome: 'Acostumado ao Extremo', descricao: 'Ao sofrer dano de fogo, de frio ou mental, pode gastar 1 PE para reduzir esse dano em 5. A cada uso a mais na mesma cena, o custo aumenta em +1 PE.' },
  },
  chefDoOutroLado: {
    livro: 'sah', nome: 'Chef do Outro Lado', pericias: ['ocultismo', 'profissao'],
    poder: { nome: 'Fome do Outro Lado', descricao: 'Profissão (cozinheiro). Partes de criaturas derrotadas viram ingredientes (categoria I, 0,5 espaço; cada criatura Pequena ou maior dá 1). Com uma ação de interlúdio e 1 ingrediente, faz um prato (Profissão DT 15+, o mestre oculta): se passar, quem come recebe RD 10 contra o elemento da criatura; se falhar, fica vulnerável a ele (até o fim da cena). Cada refeição custa 1 ponto de Sanidade permanente.' },
  },
  colegial: {
    livro: 'sah', nome: 'Colegial', pericias: ['atualidades', 'tecnologia'],
    poder: { nome: 'Poder da Amizade', descricao: 'Escolha um personagem para ser seu melhor amigo. Com ele em alcance médio e podendo trocar olhares, você recebe +2 em todos os testes de perícia. Se ele morrer, seu PE máximo cai 1 para cada 5% de NEX até o fim da missão.' },
  },
  cosplayer: {
    livro: 'sah', nome: 'Cosplayer', pericias: ['artes', 'vontade'],
    poder: { nome: 'Não é Fantasia, é Cosplay!', descricao: 'Faz testes de disfarce com Artes no lugar de Enganação. Usando um cosplay ligado ao teste que vai fazer, recebe +2 nele.' },
  },
  diplomata: {
    livro: 'sah', nome: 'Diplomata', pericias: ['atualidades', 'diplomacia'],
    poder: { nome: 'Conexões', descricao: 'Recebe +2 em Diplomacia. Se puder contatar um NPC capaz de ajudar, gasta 10 minutos e 2 PE para trocar um teste de perícia ligado ao conhecimento dele por um de Diplomacia (até o fim da cena).' },
  },
  explorador: {
    livro: 'sah', nome: 'Explorador', pericias: ['fortitude', 'sobrevivencia'],
    poder: { nome: 'Manual do Sobrevivente', descricao: 'Em testes para resistir a armadilhas, clima, doenças, fome, sede, fumaça, sono, sufocamento ou veneno (inclusive paranormais), pode gastar 2 PE para receber +5. Em interlúdio, condições de sono precárias contam como normais.' },
  },
  experimento: {
    livro: 'sah', nome: 'Experimento', pericias: ['atletismo', 'fortitude'],
    poder: { nome: 'Mutação', descricao: 'Recebe resistência a dano 2 e +2 numa perícia à escolha baseada em Força, Agilidade ou Vigor. Em compensação, sofre -1 dado em Diplomacia.' },
  },
  fanaticoPorCriaturas: {
    livro: 'sah', nome: 'Fanático por Criaturas', pericias: ['investigacao', 'ocultismo'],
    poder: { nome: 'Conhecimento Oculto', descricao: 'Pode usar Ocultismo para identificar uma criatura por imagem, rastros ou indícios. Se passar, descobre as características dela (não a identidade) e recebe +2 em todos os testes contra ela até o fim da missão.' },
  },
  fotografo: {
    livro: 'sah', nome: 'Fotógrafo', pericias: ['artes', 'percepcao'],
    poder: { nome: 'Através da Lente', descricao: 'Em testes de Investigação ou Percepção olhando por uma câmera ou analisando fotos, pode gastar 2 PE para receber +5 (quem anda olhando pela lente vai à metade do deslocamento).' },
  },
  inventorParanormal: {
    livro: 'sah', nome: 'Inventor Paranormal', pericias: ['profissao', 'vontade'],
    poder: { nome: 'Invenção Paranormal', descricao: 'Profissão (engenheiro). Tem um invento (categoria 0, 1 espaço) com um ritual de 1º círculo. Para ativar: ação padrão (ou a do ritual) e Profissão DT 15, +5 por ativação na missão. Se passar, conjura a forma básica sem gastar PE; se falhar, ele enguiça. Uma ação de interlúdio de manutenção conserta e volta a DT para 15. Pode trocar o ritual no início de cada missão.' },
  },
  jovemMistico: {
    livro: 'sah', nome: 'Jovem Místico', pericias: ['ocultismo', 'religiao'],
    poder: { nome: 'A Culpa é das Estrelas', descricao: 'Escolha um número da sorte de 1 a 6. No início de cada cena, pode gastar 1 PE e rolar 1d6: se sair seu número, recebe +2 em testes de perícia até o fim da cena. Se não sair, na próxima vez escolhe mais um número da sorte. Ao acertar, volta a ter um número só.' },
  },
  legistaDoTurnoDaNoite: {
    livro: 'sah', nome: 'Legista do Turno da Noite', pericias: ['ciencias', 'medicina'],
    poder: { nome: 'Luto Habitual', descricao: 'Sofre metade do dano mental por presenciar cenas da rotina de um legista (morte, cadáveres, órgãos). Em testes de Medicina para primeiros socorros ou necropsia, pode gastar 2 PE para receber +5.' },
  },
  mateiro: {
    livro: 'sah', nome: 'Mateiro', pericias: ['percepcao', 'sobrevivencia'],
    poder: { nome: 'Mapa Celeste', descricao: 'Vendo o céu, sabe as direções e chega sem se perder a qualquer lugar onde já esteve. Em testes de Sobrevivência, pode gastar 2 PE para rolar de novo e ficar com o melhor. Em interlúdio, sono precário conta como normal.' },
  },
  mergulhador: {
    livro: 'sah', nome: 'Mergulhador', pericias: ['atletismo', 'fortitude'],
    poder: { nome: 'Fôlego de Nadador', descricao: 'Recebe +5 PV e prende a respiração pelo dobro das rodadas. Ao nadar (Atletismo), avança o deslocamento normal em vez da metade.' },
    efeitos: { pvInicial: 5 },
  },
  motorista: {
    livro: 'sah', nome: 'Motorista', pericias: ['pilotagem', 'reflexos'],
    poder: { nome: 'Mãos no Volante', descricao: 'Não sofre penalidade em ataques por estar num veículo em movimento. Pilotando, em testes de Pilotagem ou de resistência, pode gastar 2 PE para receber +5.' },
  },
  nerdEntusiasta: {
    livro: 'sah', nome: 'Nerd Entusiasta', pericias: ['ciencias', 'tecnologia'],
    poder: { nome: 'O Inteligentão', descricao: 'O bônus da ação de interlúdio ler aumenta em +1 dado (de +1d6 para +2d6).' },
  },
  profetizado: {
    livro: 'sah', nome: 'Profetizado', pericias: ['vontade'],
    poder: { nome: 'Luta ou Fuga', descricao: 'Perícias: Vontade e mais uma à escolha, ligada à sua premonição de morte (o mestre define essa cena em segredo). Recebe +2 em Vontade. Quando surge uma referência à premonição, recebe +2 PE temporários até o fim da cena.' },
  },
  psicologo: {
    livro: 'sah', nome: 'Psicólogo', pericias: ['intuicao', 'profissao'],
    poder: { nome: 'Terapia', descricao: 'Profissão (psicólogo). Pode usar Profissão (psicólogo) como Diplomacia. 1x por rodada, quando você ou um aliado em alcance curto falha num teste de resistência contra dano mental, pode gastar 2 PE para fazer um teste de Profissão (psicólogo) no lugar.' },
  },
  reporterInvestigativo: {
    livro: 'sah', nome: 'Repórter Investigativo', pericias: ['atualidades', 'investigacao'],
    poder: { nome: 'Encontrar a Verdade', descricao: 'Pode usar Investigação no lugar de Diplomacia para persuadir e mudar atitude; nesse teste, pode gastar 2 PE para receber +5.' },
  },
};

// Selo dos livros extras (o livro básico não tem selo)
export const LIVROS = {
  sah: { sigla: 'SaH', nome: 'Sobrevivendo ao Horror' },
};

// Contagem até a morte ou a loucura (livro p. 88 e 112): com PV 0 ou SAN 0,
// ao chegar no limite (3 turnos / 3 rodadas na mesma cena) o agente morre ou fica insano
export const CONTAGENS = {
  pv: { id: 'morrendo', rotulo: 'Morrendo', final: 'Morto', unidade: 'turno', limite: 3 },
  san: { id: 'enlouquecendo', rotulo: 'Enlouquecendo', final: 'Insano', unidade: 'rodada', limite: 3 },
};

export const RECURSOS = [
  { id: 'pv', nome: 'Vida', sigla: 'PV', cor: '#d42a3c', elemento: 'sangue' },
  { id: 'san', nome: 'Sanidade', sigla: 'SAN', cor: '#a24bff', elemento: 'energia' },
  { id: 'pe', nome: 'Esforço', sigla: 'PE', cor: '#f0b429', elemento: 'conhecimento' },
];


// Elementos do Outro Lado (livro p. 118). "forte" = contra qual elemento ele é efetivo
// Categorias de tamanho dos seres (livro p. 179)
export const TAMANHOS = [
  { id: 'minusculo', nome: 'Minúsculo' },
  { id: 'pequeno', nome: 'Pequeno' },
  { id: 'medio', nome: 'Médio' },
  { id: 'grande', nome: 'Grande' },
  { id: 'enorme', nome: 'Enorme' },
  { id: 'colossal', nome: 'Colossal' },
];

export const ELEMENTOS = {
  con: { nome: 'Conhecimento', cor: '#f0b429', forte: 'ene' },
  ene: { nome: 'Energia', cor: '#a24bff', forte: 'mor' },
  mor: { nome: 'Morte', cor: '#b9b5c9', forte: 'san' },
  san: { nome: 'Sangue', cor: '#d42a3c', forte: 'con' },
  med: { nome: 'Medo', cor: '#f4f1ff', forte: null },
};

// Custo em PE de cada círculo de ritual (livro p. 119)
export const CUSTO_POR_CIRCULO = { 1: 1, 2: 3, 3: 6, 4: 10 };

// A lista de rituais fica em rituais.js (é grande) e é importada direto de lá,
// só pela ficha: assim não pesa nas outras páginas.