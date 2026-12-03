// Trilhas de classe (livro p. 26–27, 30–31 e 34–35). O agente escolhe uma no NEX 10%
// e ganha as habilidades dela no NEX 10%, 40%, 65% e 99%.
// Textos resumidos com as nossas palavras; o livro tem a versão completa.
//
// efeitos (opcional): só o que muda números na ficha, aplicado em regras.js / inventario.js
//   pvPorNex:   +PV para cada 5% de NEX
//   pericias:   { id: bônus } somado à perícia
//   cargaComInt: soma o Intelecto à Força para a carga

export const NEX_DAS_HABILIDADES = [10, 40, 65, 99];

const h = (nex, nome, texto, efeitos) => ({ nex, nome, texto, ...(efeitos && { efeitos }) });

export const TRILHAS = {
  /* ---------- Combatente ---------- */
  aniquilador: {
    classe: 'combatente', nome: 'Aniquilador',
    descricao: 'Mestre de uma arma favorita, que trata melhor que os colegas.',
    habilidades: [
      h(10, 'A Favorita', 'Escolha uma arma favorita (ex.: katana, fuzil). A categoria dela cai em I.'),
      h(40, 'Técnica Secreta', 'A categoria da favorita cai em II. Ao atacar com ela, gaste 2 PE para um efeito: Amplo (atinge mais um alvo adjacente) ou Destruidor (+1 no multiplicador de crítico). Cada efeito extra custa +2 PE.'),
      h(65, 'Técnica Sublime', 'Novos efeitos para a Técnica Secreta: Letal (+2 na margem de ameaça, pode escolher duas vezes) e Perfurante (ignora até 5 de resistência a dano).'),
      h(99, 'Máquina de Matar', 'A categoria da favorita cai em III, ela ganha +2 na margem de ameaça e o dano sobe um dado do mesmo tipo.'),
    ],
  },
  comandanteDeCampo: {
    classe: 'combatente', nome: 'Comandante de Campo',
    descricao: 'Coordena o grupo em combate e tira o melhor de cada aliado.',
    habilidades: [
      h(10, 'Inspirar Confiança', 'Reação e 2 PE: um aliado em alcance curto rola de novo um teste que acabou de fazer.'),
      h(40, 'Estrategista', 'Ação padrão e 1 PE por aliado (até seu Intelecto) em alcance curto: no próximo turno eles ganham uma ação de movimento extra.'),
      h(65, 'Brecha na Guarda', '1x por rodada, quando um aliado causa dano a um inimigo em alcance curto: reação e 2 PE para você ou outro aliado atacar esse inimigo. Inspirar Confiança e Estrategista passam a alcance médio.'),
      h(99, 'Oficial Comandante', 'Ação padrão e 5 PE: cada aliado que você vê em alcance médio ganha uma ação padrão extra no próximo turno.'),
    ],
  },
  guerreiro: {
    classe: 'combatente', nome: 'Guerreiro',
    descricao: 'Transformou o próprio corpo numa arma de corpo a corpo.',
    habilidades: [
      h(10, 'Técnica Letal', '+2 na margem de ameaça de todos os seus ataques corpo a corpo.'),
      h(40, 'Revidar', 'Ao bloquear um ataque, reação e 2 PE para atacar corpo a corpo quem te atacou.'),
      h(65, 'Força Opressora', 'Ao acertar corpo a corpo, 1 PE para derrubar ou empurrar o alvo como ação livre (empurrar ganha +5 a cada 10 de dano). Se derrubar, 1 PE para um ataque extra no alvo caído.'),
      h(99, 'Potência Máxima', 'No Ataque Especial com armas corpo a corpo, todos os bônus numéricos dobram.'),
    ],
  },
  operacoesEspeciais: {
    classe: 'combatente', nome: 'Operações Especiais',
    descricao: 'Ações calculadas: sempre um passo à frente no campo de batalha.',
    habilidades: [
      h(10, 'Iniciativa Aprimorada', '+5 em Iniciativa e uma ação de movimento extra na primeira rodada.', { pericias: { iniciativa: 5 } }),
      h(40, 'Ataque Extra', '1x por rodada, ao atacar, gaste 2 PE para fazer um ataque adicional.'),
      h(65, 'Surto de Adrenalina', '1x por rodada, 5 PE para uma ação padrão ou de movimento extra.'),
      h(99, 'Sempre Alerta', 'Uma ação padrão extra no início de cada cena de combate.'),
    ],
  },
  tropaDeChoque: {
    classe: 'combatente', nome: 'Tropa de Choque',
    descricao: 'Duro na queda: se coloca entre os aliados e o perigo.',
    habilidades: [
      h(10, 'Casca Grossa', '+1 PV para cada 5% de NEX. Ao bloquear, soma o Vigor na resistência ao dano.', { pvPorNex: 1 }),
      h(40, 'Cai Dentro', 'Quando um inimigo em alcance curto ataca um aliado: reação e 1 PE para ele fazer Vontade (DT Vig). Se falhar, precisa atacar você. Quem passa fica imune até o fim da cena.'),
      h(65, 'Duro de Matar', 'Ao sofrer dano não paranormal, reação e 2 PE para reduzir à metade. No NEX 85%, vale também para dano paranormal.'),
      h(99, 'Inquebrável', 'Machucado: +5 na Defesa e resistência a dano 5. Morrendo: não fica indefeso e ainda pode agir (segue as regras de morte).'),
    ],
  },

  /* ---------- Especialista ---------- */
  atiradorDeElite: {
    classe: 'especialista', nome: 'Atirador de Elite',
    descricao: 'Um tiro, uma morte: neutraliza ameaças de longe.',
    habilidades: [
      h(10, 'Mira de Elite', 'Proficiência com armas de fogo de balas longas; soma o Intelecto no dano delas.'),
      h(40, 'Disparo Letal', 'Ao mirar, 1 PE para +2 na margem de ameaça do próximo ataque até o fim do seu próximo turno.'),
      h(65, 'Disparo Impactante', 'Com arma de fogo de calibre grosso, 2 PE para derrubar, desarmar, empurrar ou quebrar com um ataque à distância.'),
      h(99, 'Atirar para Matar', 'Acerto crítico com arma de fogo causa o dano máximo, sem rolar.'),
    ],
  },
  infiltrador: {
    classe: 'especialista', nome: 'Infiltrador',
    descricao: 'Neutraliza alvos desprevenidos sem causar alarde.',
    habilidades: [
      h(10, 'Ataque Furtivo', '1x por rodada, contra alvo desprevenido (corpo a corpo ou alcance curto) ou flanqueado: 1 PE para +1d6 de dano. Sobe para +2d6 (NEX 40%), +3d6 (65%) e +4d6 (99%).'),
      h(40, 'Gatuno', '+5 em Atletismo e Crime, e anda com deslocamento normal enquanto se esconde.', { pericias: { atletismo: 5, crime: 5 } }),
      h(65, 'Assassinar', 'Ação de movimento e 3 PE para analisar um alvo em alcance curto: o próximo Ataque Furtivo nele dobra os dados extras e pode deixá-lo inconsciente ou morrendo (Fortitude DT Agi evita).'),
      h(99, 'Sombra Fugaz', 'Ao fazer Furtividade depois de atacar ou de outra ação chamativa, 3 PE para ignorar a penalidade de −3d20.'),
    ],
  },
  medicoDeCampo: {
    classe: 'especialista', nome: 'Médico de Campo',
    descricao: 'Primeiros socorros no meio do caos. Exige Medicina treinada e um kit de medicina.',
    habilidades: [
      h(10, 'Paramédico', 'Ação padrão e 2 PE para curar 2d10 PV em você ou num aliado adjacente. +1d10 no NEX 40%, 65% e 99% (+1 PE por dado extra).'),
      h(40, 'Equipe de Trauma', 'Ação padrão e 2 PE para remover uma condição negativa (exceto morrendo) de um aliado adjacente.'),
      h(65, 'Resgate', '1x por rodada, chega a um aliado machucado ou morrendo em alcance curto como ação livre. Ao curar ou tratar alguém, os dois ganham +5 na Defesa até seu próximo turno. Carregar alguém ocupa metade dos espaços.'),
      h(99, 'Reanimação', '1x por cena, ação completa e 10 PE para trazer de volta quem morreu nesta cena (exceto por dano massivo).'),
    ],
  },
  negociador: {
    classe: 'especialista', nome: 'Negociador',
    descricao: 'Resolve pela lábia o que nem as armas resolvem.',
    habilidades: [
      h(10, 'Eloquência', 'Ação completa e 1 PE por alvo em alcance curto: Diplomacia, Enganação ou Intimidação contra a Vontade deles. Se vencer, ficam fascinados enquanto você se concentra.'),
      h(40, 'Discurso Motivador', 'Ação padrão e 4 PE: você e os aliados em alcance curto ganham +1d20 em perícias até o fim da cena. No NEX 65%, 8 PE para +2d20.'),
      h(65, 'Eu Conheço um Cara', '1x por missão, aciona sua rede de contatos para um favor (equipamento, abrigo, resgate…), a critério do mestre.'),
      h(99, 'Truque de Mestre', '5 PE para imitar uma habilidade que viu um aliado usar nesta cena, ignorando pré-requisitos (paga os custos normais).'),
    ],
  },
  tecnico: {
    classe: 'especialista', nome: 'Técnico',
    descricao: 'Mantém, conserta e improvisa equipamento.',
    habilidades: [
      h(10, 'Inventário Otimizado', 'Soma o Intelecto à Força para calcular a carga.', { cargaComInt: true }),
      h(40, 'Remendão', 'Ação completa e 1 PE para tirar a condição quebrado de um equipamento adjacente até o fim da cena. Equipamento geral tem a categoria reduzida em I para você.'),
      h(65, 'Improvisar', 'Ação completa e 2 PE (+2 por categoria) para improvisar um equipamento geral, que quebra no fim da cena.'),
      h(99, 'Preparado para Tudo', 'Ação de movimento e 3 PE por categoria para "lembrar" que trouxe um item (exceto armas).'),
    ],
  },

  /* ---------- Ocultista ---------- */
  conduite: {
    classe: 'ocultista', nome: 'Conduíte',
    descricao: 'Domina o básico da conjuração: alcance, velocidade e interferência.',
    habilidades: [
      h(10, 'Ampliar Ritual', '+2 PE para aumentar o alcance do ritual em um passo ou dobrar a área.'),
      h(40, 'Acelerar Ritual', '1x por rodada, +4 PE para conjurar um ritual como ação livre.'),
      h(65, 'Anular Ritual', 'Alvo de um ritual: gaste o mesmo PE que ele custou e vença um teste oposto de Ocultismo para anulá-lo.'),
      h(99, 'Canalizar o Medo', 'Aprende o ritual Canalizar o Medo.'),
    ],
  },
  flagelador: {
    classe: 'ocultista', nome: 'Flagelador',
    descricao: 'Transforma dor em poder para os rituais.',
    habilidades: [
      h(10, 'Poder do Flagelo', 'Pode pagar rituais com PV: 2 PV por PE. Esses PV só voltam com descanso.'),
      h(40, 'Abraçar a Dor', 'Ao sofrer dano não paranormal, reação e 2 PE para reduzi-lo à metade.'),
      h(65, 'Absorver Agonia', 'Ao levar inimigos a 0 PV com um ritual, ganha PE temporários iguais ao círculo do ritual.'),
      h(99, 'Medo Tangível', 'Aprende o ritual Medo Tangível.'),
    ],
  },
  graduado: {
    classe: 'ocultista', nome: 'Graduado',
    descricao: 'Estuda para conhecer mais rituais e torná-los difíceis de resistir.',
    habilidades: [
      h(10, 'Saber Ampliado', 'Aprende um ritual de 1º círculo; a cada novo círculo, mais um daquele círculo. Não contam no limite.'),
      h(40, 'Grimório Ritualístico', 'Um grimório guarda rituais de 1º e 2º círculos (quantidade = Intelecto), fora do limite. Para usar, empunhe e gaste uma ação completa folheando. Ocupa 1 espaço.'),
      h(65, 'Rituais Eficientes', 'A DT para resistir aos seus rituais aumenta em +5.'),
      h(99, 'Conhecendo o Medo', 'Aprende o ritual Conhecendo o Medo.'),
    ],
  },
  intuitivo: {
    classe: 'ocultista', nome: 'Intuitivo',
    descricao: 'Mente preparada para resistir ao Outro Lado.',
    habilidades: [
      h(10, 'Mente Sã', 'Resistência paranormal +5 (+5 em testes de resistência contra efeitos paranormais).'),
      h(40, 'Presença Poderosa', 'Soma a Presença ao limite de PE por turno, só para conjurar rituais (não para DT).'),
      h(65, 'Inabalável', 'Resistência a dano mental e paranormal 10. Se passar na Vontade contra um efeito paranormal que reduz à metade, não sofre dano.'),
      h(99, 'Presença do Medo', 'Aprende o ritual Presença do Medo.'),
    ],
  },
  laminaParanormal: {
    classe: 'ocultista', nome: 'Lâmina Paranormal',
    descricao: 'Mistura luta e conjuração: o paranormal como arma.',
    habilidades: [
      h(10, 'Lâmina Maldita', 'Aprende Amaldiçoar Arma (se já conhece, custa −1 PE). Ataca com Ocultismo no lugar de Luta ou Pontaria com a arma amaldiçoada.'),
      h(40, 'Gladiador Paranormal', 'Ao acertar corpo a corpo, ganha 2 PE temporários (máximo igual ao seu limite de PE por cena). Somem no fim da cena.'),
      h(65, 'Conjuração Marcial', '1x por rodada, ao conjurar um ritual com ação padrão, 2 PE para um ataque corpo a corpo como ação livre.'),
      h(99, 'Lâmina do Medo', 'Aprende o ritual Lâmina do Medo.'),
    ],
  },

  /* ---------- Sobrevivendo ao Horror (p. 15–29): livro: 'sah' mostra o selo "SaH" ---------- */
  agenteSecreto: {
    livro: 'sah', classe: 'combatente', nome: 'Agente Secreto',
    descricao: 'Trabalha sozinho e às escondidas, com documentos, lábia e disfarces.',
    habilidades: [
      h(10, 'Carteirada', 'Treina Diplomacia ou Enganação (se já treinada, +2). No início de cada missão recebe documentos com privilégios (acesso a locais restritos, porte de armas, jurisdição), que não ocupam espaço.'),
      h(40, 'O Sorriso', '+2 em Diplomacia e Enganação. Ao falhar num desses testes, 2 PE para rolar de novo (fica com o novo). 1x por cena, pode usar Diplomacia para acalmar a si mesmo.'),
      h(65, 'Método Investigativo', 'A urgência das cenas de investigação aumenta em 1 rodada. Quando o mestre rola na tabela de eventos de investigação, 2 PE para virar "sem evento" (cada uso extra na cena custa +2 PE).'),
      h(99, 'Multifacetado', '1x por cena, gaste 5 de Sanidade: recebe todas as habilidades até NEX 65% de uma trilha de combatente ou especialista até o fim da cena (não repete trilha na missão). Essa Sanidade só volta no fim da missão.'),
    ],
  },
  cacador: {
    livro: 'sah', classe: 'combatente', nome: 'Caçador',
    descricao: 'Estuda e rastreia as criaturas até virar o predador delas.',
    habilidades: [
      h(10, 'Rastrear o Paranormal', 'Treina Sobrevivência (se já treinada, +2). Usa Sobrevivência no lugar de Ocultismo para identificar criaturas e no lugar de Investigação e Percepção para achar rastros e pistas paranormais.'),
      h(40, 'Estudar Fraquezas', 'Ação de interlúdio estudando um ser (criatura ou culto) com uma pista ligada a ele: recebe uma informação útil, e cada pista dá +1 em testes de perícia contra ele até o fim da missão.'),
      h(65, 'Atacar das Sombras', 'Sem penalidade em Furtividade por andar no deslocamento normal. Com arma silenciosa, a penalidade por atacar cai para −1 dado. Sua visibilidade inicial em furtividade é 1 abaixo.'),
      h(99, 'Estudar a Presa', 'Ao usar Estudar Fraquezas numa criatura ou cultista, esse tipo vira sua "presa": +1 dado em testes de perícia, +1 na margem de ameaça e no multiplicador de crítico e RD 5 contra ela. Uma presa por vez.'),
    ],
  },
  monstruoso: {
    livro: 'sah', classe: 'combatente', nome: 'Monstruoso',
    descricao: 'Deixa a Entidade de um elemento entrar no corpo: poder em troca da humanidade. Usa a Progressão de NEX (p. 98).',
    habilidades: [
      h(10, 'Ser Amaldiçoado', 'Treina Ocultismo (se já treinado, +2). Escolha Sangue, Morte, Conhecimento ou Energia e faça a etapa ritualística 1x por dia (senão, fome e sede). Sangue: resiste a balístico e Sangue 5, contra-ataque soma Vigor no dano, −1 dado em Ciências e Intuição. Morte: resiste a perfuração e Morte 5, imune a fadiga, soma Força nos PV, −1 dado em Diplomacia e Enganação. Conhecimento: resiste a balístico e Conhecimento 5, visão no escuro, soma Intelecto na Defesa, −1 dado em Atletismo e Acrobacia. Energia: resiste a corte, eletricidade, fogo e Energia 5, soma Agilidade na RD do bloqueio, −1 dado em Investigação e Percepção.'),
      h(40, 'Ser Macabro', 'Resistências da etapa sobem para 10 e a penalidade para −2 dados. Sangue: PE com Força; ação de movimento e PE (até Força) para curar 1d8 PV por PE. Morte: +1 dado em Intimidação, PE com Vigor, só morre no 4º turno morrendo, não come nem bebe. Conhecimento: Intelecto +1, Enganação e PE com Intelecto. Energia: PE com Agilidade; ao acertar corpo a corpo, PE (até Agilidade) para +1d6 de Energia cada.'),
      h(65, 'Ser Assustador', 'Resistências sobem para 15 e Presença −1 permanente. Sangue: 50% de ignorar dano extra de crítico e furtivo; mordida 1d8 (x2, perfuração) e 1 PE para morder junto de outro ataque. Morte: Vigor DT 15 no início do turno para sair do morrendo com 1 PV; crítico ou derrubar inimigo recupera 2 PE. Conhecimento: troca o treino de uma perícia por dados de bônus (= Intelecto) até o fim da cena. Energia: resiste também a químico; tocando fonte elétrica recupera PE (1d4 a 4d4).'),
      h(99, 'Ser Aterrorizante', 'A etapa fica permanente, você conta como criatura paranormal e as resistências sobem para 20. Sangue: Int −1, For +1, mordida cura 5 PV, aprende Forma Monstruosa. Morte: Pre −1, Vig +1, imune a Morte, volta à vida no dia seguinte (salvo se morrer por fogo ou Energia), aprende Fim Inevitável. Conhecimento: For −1, Int +1, Percepção às Cegas, aprende um ritual de Conhecimento de 4º círculo. Energia: For −1, Agi +1, paira e voa 12m, imune a paralisia física, aprende Deflagração de Energia. No NEX 75% fica perturbado para sempre; no 99%, Sanidade 1.'),
    ],
  },
  bibliotecario: {
    livro: 'sah', classe: 'especialista', nome: 'Bibliotecário',
    descricao: 'Leu de tudo um pouco: o conhecimento resolve o que a força não resolve.',
    habilidades: [
      h(10, 'Conhecimento Prático', 'Em testes de perícia (exceto Luta e Pontaria), 2 PE para trocar o atributo-base por Intelecto. Com Conhecimento Aplicado, custa 1 PE a menos.'),
      h(40, 'Leitor Contumaz', 'Cada dado de bônus da ação de interlúdio ler vira 1d8 e vale para qualquer perícia. Ao usá-lo, 2 PE para +1 dado (1d8 para 2d8).'),
      h(65, 'Rato de Biblioteca', '1x por cena, num lugar cheio de livros, alguns minutos (uma rodada em investigação): recebe os benefícios de ler ou de revisar caso.'),
      h(99, 'A Força do Saber', 'Intelecto +1 e soma o Intelecto no total de PE. Escolha uma perícia: o atributo-base dela vira Intelecto.'),
    ],
  },
  perseverante: {
    livro: 'sah', classe: 'especialista', nome: 'Perseverante',
    descricao: 'O último sobrevivente do filme de terror: nunca desiste.',
    habilidades: [
      h(10, 'Soluções Improvisadas', '2 PE para rolar de novo um dos dados de um teste que acabou de fazer e ficar com o melhor (1x por teste).'),
      h(40, 'Fuga Obstinada', '+1 dado em testes de perícia para fugir de um inimigo. Em perseguições, como presa, aguenta até 4 falhas antes de ser pego.'),
      h(65, 'Determinação Inquestionável', '1x por cena, 5 PE e uma ação padrão para remover uma condição de medo, mental ou de paralisia (o mestre pode vetar as de doença).'),
      h(99, 'Só Mais um Passo...', '1x por rodada, quando um dano reduziria seus PV a 0, 5 PE para ficar com 1 PV. Não funciona contra dano massivo.'),
    ],
  },
  muambeiro: {
    livro: 'sah', classe: 'especialista', nome: 'Muambeiro',
    descricao: 'Fabrica, conserta e sempre tem na mochila o item certo.',
    habilidades: [
      h(10, 'Mascate', 'Treina uma Profissão (armeiro, engenheiro ou químico) e +5 na capacidade de carga. Ao fabricar item improvisado, a DT cai −10 (em vez de −5).'),
      h(40, 'Fabricação Própria', 'Fabrica itens mundanos na metade do tempo: uma ação de manutenção faz duas munições, explosivos ou consumíveis, e basta uma para armas, proteções e equipamentos gerais.'),
      h(65, 'Laboratório de Campo', 'Treina outra Profissão (armeiro, engenheiro ou químico; se já treinado, +5). Pode fabricar e consertar itens paranormais em campo (3 ações de interlúdio, p. 94).'),
      h(99, 'Achado Conveniente', 'Ação completa e 5 PE para "produzir" um item de até categoria III (não paranormal). Funciona até o fim da cena e depois quebra.'),
    ],
  },
  exorcista: {
    livro: 'sah', classe: 'ocultista', nome: 'Exorcista',
    descricao: 'Usa a fé como arma contra o Outro Lado.',
    habilidades: [
      h(10, 'Revelação do Mal', 'Treina Religião (se já treinada, +2). Usa Religião no lugar de Investigação e Percepção para notar seres, rastros ou pistas paranormais.'),
      h(40, 'Poder da Fé', 'Veterano em Religião (se já for, +1 dado). Ao falhar num teste de resistência, 2 PE para repetir usando Religião (fica com o segundo).'),
      h(65, 'Parareligiosidade', 'Ao conjurar um ritual, +2 PE para somar o efeito de um catalisador ritualístico à sua escolha.'),
      h(99, 'Chagas da Resistência', 'Quando sua Sanidade seria reduzida a 0, gaste 10 PV para ficar com 1 de Sanidade.'),
    ],
  },
  possuido: {
    livro: 'sah', classe: 'ocultista', nome: 'Possuído',
    descricao: 'Carrega o paranormal dentro de si, querendo ou não.',
    habilidades: [
      h(10, 'Poder Não Desejado', 'Sempre que ganharia um poder de ocultista, recebe Transcender. Tem pontos de possessão (PP) = 3 + 2 por Transcender; gasta até sua Presença por turno, e cada PP recupera 10 PV ou 2 PE. Recupera 1 PP ao dormir no interlúdio.'),
      h(40, 'As Sombras Dentro de Mim', 'Recupera 2 PP ao dormir. 2 PE: +1 dado em Acrobacia, Atletismo e Furtividade por uma rodada (em furtividade, a visibilidade sobe só −1).'),
      h(65, 'Ele Me Ensina', 'Escolha entre Transcender ou o primeiro poder de outra trilha de ocultista (com os pré-requisitos).'),
      h(99, 'Tornamo-nos Um', 'Pela afinidade, 6 PE: Sangue, cura 50 PV e fica fortíssimo até o próximo turno; Morte, um turno extra no fim da rodada; Conhecimento, um poder qualquer até o fim da cena (Vontade DT 15 +5 por uso, ou perde 1d6 de Sanidade por uso); Energia, teletransporte em alcance médio.'),
    ],
  },
  parapsicologo: {
    livro: 'sah', classe: 'ocultista', nome: 'Parapsicólogo',
    descricao: 'Cura a mente usando o que aprendeu do Outro Lado. Exige treino em Profissão (psicólogo).',
    habilidades: [
      h(10, 'Terapia', 'Profissão (psicólogo) vale como Diplomacia. 1x por rodada, quando você ou um aliado em alcance curto falha na resistência contra dano mental, 2 PE para usar Profissão (psicólogo) no lugar. Se já tem Terapia (origem), custa 1 PE e dá +2 em Profissão.'),
      h(40, 'Palavras-chave', 'Ao passar num teste para acalmar, gaste PE (até seu limite): cada PE recupera 1 de Sanidade da pessoa.'),
      h(65, 'Reprogramação Mental', '5 PE e uma ação de interlúdio com uma pessoa voluntária em alcance curto: até o próximo interlúdio ela recebe um poder geral, um da própria classe ou o primeiro de outra trilha (cumprindo os pré-requisitos).'),
      h(99, 'A Sanidade Está Lá Fora', 'Ação de movimento e 5 PE para remover todas as condições de medo ou mentais de uma pessoa adjacente (ou de você).'),
    ],
  },
};

/* ---------- Trilhas de Sobrevivente (p. 31–32) ----------
   porEstagio: o "nex" das habilidades é o estágio (2 e 4), não o NEX.
   Durão: +4 PV no estágio 2 e mais +2 ao chegar no 3 (somados em regras.js, baseDoSobrevivente). */
Object.assign(TRILHAS, {
  durao: {
    livro: 'sah', classe: 'sobrevivente', nome: 'Durão', porEstagio: true,
    descricao: 'Resistente, defende a si e aos outros no perigo (atleta, segurança, operário…).',
    habilidades: [
      h(2, 'Durão', '+4 PV. Ao subir para o estágio 3, mais +2 PV.', { pvFixo: 4 }),
      h(4, 'Pancada Forte', 'Ao atacar, 1 PE para +1 dado no teste de ataque. Se virar combatente (Treinamento Especial), perde esta habilidade, mas o Ataque Especial custa 1 PE a menos.'),
    ],
  },
  esperto: {
    livro: 'sah', classe: 'sobrevivente', nome: 'Esperto', porEstagio: true,
    descricao: 'Estudante, técnico, engenheiro: resolve com conhecimento e lábia.',
    habilidades: [
      h(2, 'Esperto', 'Treina uma perícia a mais, à escolha.'),
      h(4, 'Entendido', 'Escolha duas perícias treinadas (exceto Luta e Pontaria): nelas, 1 PE para somar +1d4 no resultado. Se virar especialista, perde esta habilidade, mas o Perito custa 1 PE a menos.'),
    ],
  },
  esoterico: {
    livro: 'sah', classe: 'sobrevivente', nome: 'Esotérico', porEstagio: true,
    descricao: 'Ligado a religião, astrologia ou cartomancia: sente o Outro Lado.',
    habilidades: [
      h(2, 'Esotérico', 'Ação padrão e 1 PE para sentir energias paranormais em alcance curto (uma pista ou alerta de perigo; o mestre diz o que você percebe).'),
      h(4, 'Iniciado', 'Aprende um ritual de 1º círculo. Se virar ocultista, ele soma-se aos três de Escolhido pelo Outro Lado.'),
    ],
  },
});

// Trilhas de uma classe, em ordem alfabética
export const trilhasDaClasse = (classe) =>
  Object.entries(TRILHAS)
    .filter(([, t]) => t.classe === classe)
    .sort(([, a], [, b]) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(([id, t]) => ({ id, ...t }));
