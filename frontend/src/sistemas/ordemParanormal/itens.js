// Equipamento do Ordem Paranormal (capítulo 3).
// Os números são das tabelas; as descrições são resumos nossos.

// Patentes (Tabela 3.1): limites = quantos itens de categoria I, II, III e IV a patente libera
export const PATENTES = [
  { nome: 'Recruta', pp: 0, credito: 'Baixo', limites: [2, 0, 0, 0] },
  { nome: 'Operador', pp: 20, credito: 'Médio', limites: [3, 1, 0, 0] },
  { nome: 'Agente especial', pp: 50, credito: 'Médio', limites: [3, 2, 1, 0] },
  { nome: 'Oficial de operações', pp: 100, credito: 'Alto', limites: [3, 3, 2, 1] },
  { nome: 'Agente de elite', pp: 200, credito: 'Ilimitado', limites: [3, 3, 3, 2] },
];

// Grupos do catálogo, na ordem das abas
export const TIPOS_DE_ITEM = {
  arma: 'Armas',
  municao: 'Munições',
  protecao: 'Proteções',
  acessorio: 'Acessórios',
  explosivo: 'Explosivos',
  operacional: 'Operacionais',
  paranormal: 'Paranormais',
  outro: 'Outros',
};

export const TIPOS_DE_DANO = { C: 'Corte', I: 'Impacto', P: 'Perfuração', B: 'Balístico', F: 'Fogo' };

/* ---------- Armas (Tabela 3.3) ---------- */
// prof: simples, taticas ou pesadas · empunhadura: leve, umaMao ou duasMaos · alcance null = corpo a corpo
const arma = (nome, prof, empunhadura, categoria, dano, critico, alcance, tipoDano, espacos, descricao) => ({
  nome, tipo: 'arma', categoria, espacos, descricao,
  arma: { prof, empunhadura, dano, critico, alcance, tipoDano },
});

const ARMAS = {
  // Simples
  faca: arma('Faca', 'simples', 'leve', 0, '1d4', '19', 'Curto', 'C', 1, 'Ágil. Pode ser arremessada.'),
  martelo: arma('Martelo', 'simples', 'leve', 0, '1d6', 'x2', null, 'I', 1, 'Ferramenta comum usada como arma.'),
  punhal: arma('Punhal', 'simples', 'leve', 0, '1d4', 'x3', null, 'P', 1, 'Ágil. Comum em rituais de cultistas.'),
  bastao: arma('Bastão', 'simples', 'umaMao', 0, '1d6/1d8', 'x2', null, 'I', 1, '1d6 com uma mão, 1d8 com as duas.'),
  machete: arma('Machete', 'simples', 'umaMao', 0, '1d6', '19', null, 'C', 1, 'Lâmina longa usada para abrir trilhas.'),
  lanca: arma('Lança', 'simples', 'umaMao', 0, '1d6', 'x2', 'Curto', 'P', 1, 'Pode ser arremessada.'),
  cajado: arma('Cajado', 'simples', 'duasMaos', 0, '1d6/1d6', 'x2', null, 'I', 2, 'Ágil. Bastão longo de duas pontas.'),
  arco: arma('Arco', 'simples', 'duasMaos', 0, '1d6', 'x3', 'Médio', 'P', 2, 'Usa flechas.'),
  besta: arma('Besta', 'simples', 'duasMaos', 0, '1d8', '19', 'Médio', 'P', 2, 'Recarregar: ação de movimento. Usa flechas.'),
  pistola: arma('Pistola', 'simples', 'leve', 1, '1d12', '18', 'Curto', 'B', 1, 'Usa balas curtas.'),
  revolver: arma('Revólver', 'simples', 'leve', 1, '2d6', '19/x3', 'Curto', 'B', 1, 'Usa balas curtas.'),
  fuzilDeCaca: arma('Fuzil de caça', 'simples', 'duasMaos', 1, '2d8', '19/x3', 'Médio', 'B', 2, 'Usa balas longas.'),
  // Táticas
  machadinha: arma('Machadinha', 'taticas', 'leve', 0, '1d6', 'x3', 'Curto', 'C', 1, 'Pode ser arremessada.'),
  nunchaku: arma('Nunchaku', 'taticas', 'leve', 0, '1d8', 'x2', null, 'I', 1, 'Ágil.'),
  corrente: arma('Corrente', 'taticas', 'umaMao', 0, '1d8', 'x2', null, 'I', 1, '+2 para desarmar e derrubar.'),
  espada: arma('Espada', 'taticas', 'umaMao', 1, '1d8/1d10', '19', null, 'C', 1, '1d8 com uma mão, 1d10 com as duas.'),
  florete: arma('Florete', 'taticas', 'umaMao', 1, '1d6', '18', null, 'C', 1, 'Ágil.'),
  machado: arma('Machado', 'taticas', 'umaMao', 1, '1d8', 'x3', null, 'C', 1, 'Ferramenta de lenhador e bombeiro.'),
  maca: arma('Maça', 'taticas', 'umaMao', 1, '2d4', 'x2', null, 'I', 1, 'Bastão com cabeça metálica.'),
  acha: arma('Acha', 'taticas', 'duasMaos', 1, '1d12', 'x3', null, 'C', 2, 'Machado grande e pesado.'),
  gadanho: arma('Gadanho', 'taticas', 'duasMaos', 1, '2d4', 'x4', null, 'C', 2, 'Foice grande de duas mãos.'),
  katana: arma('Katana', 'taticas', 'duasMaos', 1, '1d10', '19', null, 'C', 2, 'Ágil. Veterano em Luta usa com uma mão.'),
  marreta: arma('Marreta', 'taticas', 'duasMaos', 1, '3d4', 'x2', null, 'I', 2, 'Feita para demolir paredes.'),
  montante: arma('Montante', 'taticas', 'duasMaos', 1, '2d6', '19', null, 'C', 2, 'Espada enorme de 1,5m.'),
  motosserra: arma('Motosserra', 'taticas', 'duasMaos', 1, '3d6', 'x2', null, 'C', 2, 'Cada 6 no dano rola mais um dado. −1 dado no ataque.'),
  arcoComposto: arma('Arco composto', 'taticas', 'duasMaos', 1, '1d10', 'x3', 'Médio', 'P', 2, 'Soma Força no dano. Usa flechas.'),
  balestra: arma('Balestra', 'taticas', 'duasMaos', 1, '1d12', '19', 'Médio', 'P', 2, 'Recarregar: ação de movimento. Usa flechas.'),
  submetralhadora: arma('Submetralhadora', 'taticas', 'umaMao', 1, '2d6', '19/x3', 'Curto', 'B', 1, 'Automática. Usa balas curtas.'),
  espingarda: arma('Espingarda', 'taticas', 'duasMaos', 1, '4d6', 'x3', 'Curto', 'B', 2, 'Usa cartuchos.'),
  fuzilDeAssalto: arma('Fuzil de assalto', 'taticas', 'duasMaos', 2, '2d10', '19/x3', 'Médio', 'B', 2, 'Automática. Usa balas longas.'),
  fuzilDePrecisao: arma('Fuzil de precisão', 'taticas', 'duasMaos', 3, '2d10', '19/x3', 'Longo', 'B', 2, 'Veterano em Pontaria que mirar: +5 na margem. Usa balas longas.'),
  // Pesadas
  bazuca: arma('Bazuca', 'pesadas', 'duasMaos', 3, '10d8', 'x2', 'Médio', 'I', 2, 'Raio de 3m em volta do alvo. Recarregar: ação de movimento.'),
  lancaChamas: arma('Lança-chamas', 'pesadas', 'duasMaos', 3, '6d6', 'x2', 'Curto', 'F', 2, 'Linha de 1,5m; quem é atingido fica em chamas.'),
  metralhadora: arma('Metralhadora', 'pesadas', 'duasMaos', 2, '2d12', '19/x3', 'Médio', 'B', 2, 'Automática. Exige Força 4 ou apoiar no tripé, senão −5 no ataque.'),
};

/* ---------- Outros itens ---------- */
const item = (tipo, nome, categoria, espacos, descricao) => ({ nome, tipo, categoria, espacos, descricao });
const protecao = (nome, categoria, espacos, defesa, descricao) => ({
  ...item('protecao', nome, categoria, espacos, descricao), protecao: { defesa },
});

/* ---------- Sobrevivendo ao Horror (Tabelas 1.4 e 1.5, p. 37–45): livro: 'sah' mostra o selo ---------- */
const sah = (obj) => ({ ...obj, livro: 'sah' });
// Item amaldiçoado: paranormal, com a entidade (elemento) dele
const amaldicoado = (elemento, nome, categoria, espacos, descricao) => ({ ...item('paranormal', nome, categoria, espacos, descricao), elemento });

const ITENS_SAH = Object.fromEntries(Object.entries({
  // Armas simples
  pregadorPneumatico: arma('Pregador pneumático', 'simples', 'umaMao', 0, '1d4', 'x4', 'Curto', 'P', 1, 'Ferramenta que dispara pregos; 300 pregos duram a missão inteira.'),
  estilingue: arma('Estilingue', 'simples', 'duasMaos', 0, '1d4', 'x2', 'Curto', 'I', 1, 'Soma a Força no dano. Usa bolinhas ou pedras. Também arremessa granadas a alcance longo.'),
  revolverCompacto: arma('Revólver compacto', 'simples', 'leve', 1, '2d4', '19/x3', 'Curto', 'P', 1, 'Treinado em Crime carrega escondido sem ocupar espaço. Usa balas curtas (5 balas).'),
  // Armas táticas
  baioneta: arma('Baioneta', 'taticas', 'leve', 0, '1d4', '19', null, 'P', 1, 'Ação de movimento para fixar numa arma de fogo de duas mãos: vira arma ágil de 1d6 (atirar com ela fixada: −1 dado).'),
  facaTatica: arma('Faca tática', 'taticas', 'leve', 1, '1d6', '19', 'Curto', 'C', 1, 'Ágil, pode ser arremessada. +2 no contra-ataque; no bloqueio, 2 PE e sacrificar a faca para +20 de RD.'),
  ganchoDeCarne: arma('Gancho de carne', 'taticas', 'leve', 0, '1d4', 'x4', null, 'P', 1, 'Amarrado a corda ou corrente, alcança 4,5m (e ocupa 2 espaços).'),
  bastaoPolicial: arma('Bastão policial', 'taticas', 'umaMao', 1, '1d6', 'x2', null, 'I', 1, 'Ágil. Ao se esquivar empunhando, o bônus na Defesa aumenta em +1.'),
  picareta: arma('Picareta', 'taticas', 'umaMao', 0, '1d6', 'x4', null, 'P', 1, 'Ferramenta de mineração usada como arma.'),
  shuriken: arma('Shuriken', 'taticas', 'leve', 1, '1d4', 'x2', 'Curto', 'P', 0.5, 'Arremesso. Veterano em Pontaria: 1x por rodada, 1 PE para um ataque extra. Um pacote dura duas cenas.'),
  pistolaPesada: arma('Pistola pesada', 'taticas', 'umaMao', 1, '2d8', '18', 'Curto', 'B', 1, '−1 dado no ataque com uma mão (sem penalidade com as duas). Usa balas curtas (10 balas).'),
  espingardaDeCanoDuplo: arma('Espingarda de cano duplo', 'taticas', 'duasMaos', 2, '4d6', 'x3', 'Curto', 'B', 2, 'Recarregar após os dois tiros: ação de movimento. Pode disparar os dois canos juntos (−1 dado no ataque, 6d6). Usa cartuchos.'),

  // Acessórios
  amuletoSagrado: item('acessorio', 'Amuleto sagrado', 0, 1, 'Vestido: +2 em Religião e Vontade.'),
  celular: item('acessorio', 'Celular', 0, 1, 'Fotos, áudio, vídeo e ligações. Com internet, +2 em testes para buscar informação. Lanterna fraca (cone de 4,5m).'),
  chaveDeFendaUniversal: item('acessorio', 'Chave de fenda universal', 0, 1, '+2 em testes para consertar ou criar objetos (também como item de apoio, ex.: hackear).'),
  chaves: item('acessorio', 'Chaves', 0, 1, 'Jogar o molho para distrair: +2 em Furtividade na mesma rodada.'),
  documentosFalsos: item('acessorio', 'Documentos falsos', 1, 1, '+2 em Diplomacia, Enganação e Intimidação para se passar pela identidade falsa.'),
  manualOperacional: item('acessorio', 'Manual operacional', 1, 1, 'Uma ação de interlúdio lendo: usa a perícia do manual como treinado até o próximo interlúdio (o aprimorado dá +5). Um por vez.'),
  notebook: item('acessorio', 'Notebook', 0, 2, 'Com internet, +2 em testes para buscar informação. Relaxando no interlúdio, +1 de Sanidade. Ilumina um cone de 4,5m.'),

  // Explosivos
  dinamite: item('explosivo', 'Dinamite', 1, 1, 'Ação padrão: acende e arremessa (alcance médio). Raio 6m: 4d6 de impacto + 4d6 de fogo e em chamas (Reflexos DT Agi reduz à metade e evita as chamas).'),
  explosivoPlastico: item('explosivo', 'Explosivo plástico', 1, 1, 'Duas rodadas para instalar; detona com ação livre (alcance longo) ou com fogo/eletricidade. Raio 3m: 16d6 de impacto (Reflexos DT Int reduz à metade). Com especialista: dobro em objetos e ignora RD.'),
  galaoVermelho: item('explosivo', 'Galão vermelho', 0, 2, 'Explode ao sofrer dano de fogo ou balístico: esfera de 6m, 12d6 de fogo e em chamas (Reflexos DT 25 reduz à metade e evita). A área queima (1d6 por rodada).'),
  granadaDeGasSonifero: item('explosivo', 'Granada de gás sonífero', 1, 1, 'Raio 6m por 2 rodadas: inconscientes e caídos (em atividade intensa, exaustos 1 rodada e depois fatigados). Fortitude DT Agi reduz a fatigado por 1d4 rodadas.'),
  granadaDePem: item('explosivo', 'Granada de PEM', 1, 1, 'Desliga os eletrônicos num raio de 18m até o fim da cena. Criaturas de Energia: 6d6 de impacto e atordoadas 1 rodada (1x por cena; Fortitude DT Agi reduz à metade e evita).'),

  // Operacionais
  alarmeDeMovimento: item('operacional', 'Alarme de movimento', 0, 1, 'Ação completa para instalar: avisa no celular quando algo Pequeno ou maior se move num cone de 30m (aviso discreto ou alarme sonoro).'),
  alimentoEnergetico: item('operacional', 'Alimento energético', 2, 1, 'Ação padrão para consumir: recupera 1d4 PE.'),
  aplicadorDeMedicamentos: item('operacional', 'Aplicador de medicamentos', 1, 1, 'Preso ao braço ou perna: aplica cicatrizante ou medicamento com ação de movimento. Leva 3 doses (carregar uma: ação padrão).'),
  bracadeiraReforcada: item('operacional', 'Braçadeira reforçada', 1, 1, '+2 na RD ao bloquear.'),
  caoAdestrado: item('operacional', 'Cão adestrado', 1, 0, 'Aliado (treinado em Adestramento): +2 em Investigação e Percepção. Ladrar e Morder: 1 PE, +2 na Defesa por 1 rodada.'),
  coldreSaqueRapido: item('operacional', 'Coldre saque rápido', 1, 1, '1x por rodada, saca ou guarda uma arma de fogo leve como ação livre.'),
  equipamentoDeEscuta: item('operacional', 'Equipamento de escuta', 1, 1, 'Receptor (alcance 90m) e três transmissores que captam sons num raio de 9m. Instalar: minutos e Crime DT 20 (o resultado é a DT para achá-lo).'),
  estrepes: item('operacional', 'Estrepes (saco)', 0, 1, 'Ação padrão: cobre um quadrado de 1,5m. Quem pisa sofre 1d4 de perfuração e fica lento por um dia (Reflexos DT Agi evita). Em perseguição, −1 dado para quem pisar.'),
  faixaDePregos: item('operacional', 'Faixa de pregos', 1, 2, 'Como estrepes, numa linha de 9m. Fura os pneus de veículos que passam (deslocamento pela metade).'),
  isqueiro: item('operacional', 'Isqueiro', 0, 0.5, 'Ação de movimento: chama pequena que acende inflamáveis e ilumina 3m.'),
  antibiotico: item('operacional', 'Antibiótico', 1, 0.5, 'Medicamento (ação padrão): +5 no próximo teste de Fortitude contra doença até o fim do dia.'),
  antidoto: item('operacional', 'Antídoto', 1, 0.5, 'Medicamento: +5 no próximo teste de Fortitude contra veneno até o fim do dia. O específico remove o veneno.'),
  antiemetico: item('operacional', 'Antiemético', 1, 0.5, 'Medicamento: remove enjoado e dá +5 para evitá-lo até o fim do dia.'),
  antihistaminico: item('operacional', 'Anti-histamínico', 1, 0.5, 'Medicamento: +5 no próximo teste contra alergia até o fim do dia.'),
  antiInflamatorio: item('operacional', 'Anti-inflamatório', 1, 0.5, 'Medicamento: 1d8+2 PV temporários.'),
  antitermico: item('operacional', 'Antitérmico', 1, 0.5, 'Medicamento: novo teste contra uma condição mental (1x por condição).'),
  broncodilatador: item('operacional', 'Broncodilatador', 1, 0.5, 'Medicamento: +5 para evitar asfixiado ou fatigado até o fim do dia.'),
  coagulante: item('operacional', 'Coagulante', 1, 0.5, 'Medicamento: +5 para estabilizar o sangramento até o fim do dia; com Medicina para tirar alguém do morrendo, +5.'),
  oculosDeVisaoNoturna: item('operacional', 'Óculos de visão noturna', 1, 1, 'Enxerga no escuro, mas −1 dado em resistência contra ofuscado e efeitos de luz.'),
  oculosEscuros: item('operacional', 'Óculos escuros', 0, 1, 'Vestido: não pode ser ofuscado.'),
  pa: item('operacional', 'Pá', 0, 2, '+5 em Força para cavar ou mover detritos. Em combate, conta como bastão.'),
  paraquedas: item('operacional', 'Paraquedas', 1, 2, 'Anula o dano de queda. Sem veterano numa perícia adequada, ou em quedas curtas: Reflexos DT 20 (se falhar, metade do dano).'),
  trajeDeMergulho: item('operacional', 'Traje de mergulho', 1, 2, '1 hora de oxigênio. +5 em resistência contra efeitos ambientais e RD 5 a químico. Ocupa o espaço de uma vestimenta (vestir: ação completa).'),
  trajeEspacial: item('operacional', 'Traje espacial', 2, 5, '8 horas de oxigênio. +10 em resistência contra efeitos ambientais e RD 20 a químico. Ocupa uma vestimenta (vestir: duas rodadas).'),

  // Paranormais
  catalisadorAmpliador: item('paranormal', 'Catalisador ritualístico: ampliador', 1, 0.5, 'De um elemento, gasto ao usar. O alcance do ritual sobe um passo ou a área dobra. Um por ritual.'),
  catalisadorPerturbador: item('paranormal', 'Catalisador ritualístico: perturbador', 1, 0.5, 'De um elemento, gasto ao usar. A DT para resistir ao ritual aumenta em +2. Um por ritual.'),
  catalisadorPotencializador: item('paranormal', 'Catalisador ritualístico: potencializador', 1, 0.5, 'De um elemento, gasto ao usar. O dano do ritual aumenta em um dado do mesmo tipo. Um por ritual.'),
  catalisadorProlongador: item('paranormal', 'Catalisador ritualístico: prolongador', 1, 0.5, 'De um elemento, gasto ao usar. A duração do ritual dobra (não vale para instantâneos ou sustentados). Um por ritual.'),
  ligacaoDiretaInfernal: item('paranormal', 'Ligação Direta Infernal', 2, 1, 'Ação completa para ligar um veículo: ele ganha RD 20 e imunidade a Sangue, e você +5 em Pilotagem. Falhas em Pilotagem têm consequências piores. Tirar: ação completa.'),
  medidorDeCondicaoVertebral: item('paranormal', 'Medidor de Condição Vertebral', 2, 1, 'Conectar à coluna: ação completa e atordoado 1 rodada. Vestimenta: +2 em Fortitude; as luzes mostram a saúde do usuário e efeitos paranormais, dando +5 em Medicina para ajudá-lo.'),
  peDeMorto: item('paranormal', 'Pé de Morto', 2, 1, 'Botas de pele amaldiçoada por Morte: +5 em Furtividade e, em cenas de furtividade, ações chamativas de movimento aumentam a visibilidade só em +1.'),
  pendriveSelado: item('paranormal', 'Pen drive selado', 2, 0.5, 'Selado com sigilos de Conhecimento: não é afetado por rituais, seres e efeitos de Energia, e pode invadir outros dispositivos sem ser contaminado.'),
  valeteDaSalvacao: item('paranormal', 'Valete da Salvação', 1, 0.5, 'Ação padrão para atirar a carta: ela voa até a melhor rota de fuga em alcance médio e some. Numa perseguição, passa direto na ação de cortar caminho.'),

  // Itens amaldiçoados (Tabela 1.6, p. 57–61). "elemento" = a entidade do item
  conectorDeMembros: amaldicoado('san', 'Conector de Membros', 3, 1, 'Ação padrão: religa braço, perna ou cabeça cortados há até 3 rodadas (tira do morrendo/morto: inconsciente com 1 PV). 25% de o membro ganhar "vida própria" (perna: lento; braço: −1 dado; cabeça: 25% de ficar confuso em cada cena de tensão).'),
  doseDaPraga: amaldicoado('san', "Dose d'A Praga", 3, 1, 'Ação padrão: você ou um ser adjacente recebe Arma de Sangue, Sangue de Ferro e Sangue Vivo até o fim da cena. Depois, Fortitude DT 20 (+5 por dose desde o último interlúdio): se falhar, 2d4 de dano mental e fica com os poderes e sob Ódio Incontrolável até o fim da próxima cena.'),
  mandibulaAgonizante: amaldicoado('san', 'Mandíbula Agonizante', 2, 1, 'Ação padrão: arremessa em alcance médio e ela grita, abafando sons num raio de 30m até o fim da cena. Em furtividade, passa direto num teste para distrair. Criaturas de Sangue precisam de Vontade DT 35 para não ir comê-la. Uma vez por cena.'),
  retalhoTenebroso: amaldicoado('san', 'Retalho Tenebroso', 2, 1, 'Ação padrão para pôr no rosto: faro, visão no escuro, vulnerabilidade a Morte e −2 dados em perícias sociais. Cada dia seguido usando, +1 no dano (cumulativo), mas perde 1d6 PV por dia (Fortitude DT 15, +5 por teste, evita). Tirar: ação padrão e Fortitude.'),
  ampulhetaDoTempoSofrido: amaldicoado('mor', 'Ampulheta do Tempo Sofrido', 2, 1, 'Empunhando, 5 PE para receber na hora os benefícios de uma ação de interlúdio. Só pode usar de novo depois de gastar uma ação de interlúdio para "devolver o tempo".'),
  injecaoDeLodo: amaldicoado('mor', 'Injeção de Lodo', 2, 0.5, 'Ação padrão: você ou um ser adjacente voluntário fica vulnerável a balístico e Energia até o fim da cena, mas na próxima vez que chegaria a 0 PV, fica com 1 PV.'),
  instantaneoMortal: amaldicoado('mor', 'Instantâneo Mortal', 2, 0.5, 'Foto dos últimos momentos de alguém. Empunhando, num teste para procurar pistas ligado à morte da foto, 1 PE: a imagem aponta uma direção útil (+1 dado).'),
  projetilDeLodoCurto: amaldicoado('mor', 'Projétil de Lodo (curto)', 1, 1, 'Munição (balas curtas): todo o dano da arma vira de Morte. No fim da cena, se desfaz.'),
  projetilDeLodoLongo: amaldicoado('mor', 'Projétil de Lodo (longo)', 2, 1, 'Munição (balas longas): todo o dano da arma vira de Morte. No fim da cena, se desfaz.'),
  radioChiador: amaldicoado('mor', 'Rádio Chiador', 2, 1, 'Ligado (pilhas de 12 horas), chia mais alto conforme criaturas paranormais se aproximam, em alcance extremo: dá a direção e a distância. Criaturas tendem a ser atraídas pelo chiado.'),
  cameraObscura: amaldicoado('con', 'Câmera Obscura', 3, 1, 'Câmera de aura com lente de revelação: a DT para resistir aumenta em +10 e, se falhar, a criatura sofre 6d6 de frio (só as que têm invisibilidade, incorporeidade ou camuflagem).'),
  enxameFantasmagorico: amaldicoado('con', 'Enxame Fantasmagórico', 3, 1, 'Manto de traças e mariposas: vestido, você fica invisível, mas sofre 1 de dano mental (ignora resistências) no início de cada turno.'),
  repositorioDoFracasso: amaldicoado('con', 'Repositório do Fracasso', 2, 1, 'Cada 1 que uma criatura paranormal em alcance médio tirar num d20 dá 1 carga (máx. 6). 1x por rodada, gaste uma carga para recuperar 1d4 PE, com −1 cumulativo em Vontade até o próximo interlúdio.'),
  tabulaDoSaberCustoso: amaldicoado('con', 'Tábula do Saber Custoso', 2, 1, 'Empunhando, recebe os benefícios de treinado numa perícia por um teste; perde Sanidade igual ao atributo-chave dessa perícia.'),
  arreioNeural: amaldicoado('ene', 'Arreio Neural', 2, 1, 'Usando, sempre que sofre 5 ou mais de dano de eletricidade ou Energia, recupera 1 PE (no máximo o dobro do Vigor por dia).'),
  centrifugadorExistencial: amaldicoado('ene', 'Centrifugador Existencial', 3, 1, 'Ação padrão e 3 PE: você se divide em dois e ganha um turno extra no fim da rodada; ao fim, sorteia qual versão fica. Depois, Ocultismo DT 15 (+5 por uso no dia): se falhar, perde metade dos atributos (recupera 1 de cada por interlúdio).'),
  espelhoRefletor: amaldicoado('ene', 'Espelho Refletor', 2, 1, 'Ação de movimento: observa pontos fora da sua visão em alcance médio (+1 dado em Percepção, vê até atrás de cobertura total). Ao sofrer dano de Energia, pode sacrificar o espelho para evitar e refletir o dano de volta.'),
  fuzilAlheio: amaldicoado('ene', 'Fuzil Alheio', 4, 2, 'Fuzil de precisão alienígena com mira laser: causa dano de Energia e não precisa de munição.'),
  aPrimeiraAdaga: amaldicoado('med', 'A Primeira Adaga', 3, 1, 'Treinado em Ocultismo: usada como componente, soma os efeitos dos catalisadores ampliador, perturbador, potencializador e prolongador, e o ritual leva 1 rodada para conjurar. Custo: o conjurador perde PV igual à metade dos PV totais (conta como dano massivo).'),
}).map(([id, obj]) => [id, sah(obj)]));

export const ITENS = {
  ...ARMAS,

  // Munições (Tabela 3.4)
  balasCurtas: item('municao', 'Balas curtas', 0, 1, 'Um pacote dura duas cenas.'),
  balasLongas: item('municao', 'Balas longas', 1, 1, 'Um pacote dura uma cena.'),
  cartuchos: item('municao', 'Cartuchos', 1, 1, 'Um pacote dura uma cena.'),
  combustivel: item('municao', 'Combustível', 1, 1, 'Um tanque dura uma cena.'),
  flechas: item('municao', 'Flechas', 0, 1, 'Duram a missão inteira.'),
  foguete: item('municao', 'Foguete', 1, 1, 'Um único disparo.'),

  // Proteções (Tabela 3.6)
  protecaoLeve: protecao('Proteção leve', 1, 2, 5, 'Jaqueta de couro pesada ou colete de kevlar.'),
  protecaoPesada: protecao('Proteção pesada', 2, 5, 10, 'RD 2 a balístico, corte, impacto e perfuração; −5 em Acrobacia, Crime e Furtividade.'),
  escudo: protecao('Escudo', 1, 2, 2, 'Empunhado numa mão; soma com outra proteção.'),

  // Acessórios
  kitDePericia: item('acessorio', 'Kit de perícia', 0, 1, 'Ferramentas de uma perícia que exige kit. Sem ele, −5 no teste.'),
  utensilio: item('acessorio', 'Utensílio', 1, 1, '+2 numa perícia (menos Luta e Pontaria). Precisa ser empunhado.'),
  vestimenta: item('acessorio', 'Vestimenta', 1, 1, '+2 numa perícia (menos Luta e Pontaria). Máximo de duas.'),

  // Explosivos
  granadaDeAtordoamento: item('explosivo', 'Granada de atordoamento', 0, 1, 'Raio 6m: atordoado 1 rodada (Fortitude DT Agi reduz para ofuscado e surdo).'),
  granadaDeFragmentacao: item('explosivo', 'Granada de fragmentação', 1, 1, 'Raio 6m: 8d6 de perfuração (Reflexos DT Agi reduz à metade).'),
  granadaDeFumaca: item('explosivo', 'Granada de fumaça', 0, 1, 'Raio 6m: cegos e com camuflagem total por 2 rodadas.'),
  granadaIncendiaria: item('explosivo', 'Granada incendiária', 1, 1, 'Raio 6m: 6d6 de fogo e em chamas (Reflexos DT Agi reduz à metade).'),
  minaAntipessoal: item('explosivo', 'Mina antipessoal', 1, 1, 'Cone 6m: 12d6 de perfuração (Reflexos DT Int reduz à metade).'),

  // Operacionais
  algemas: item('operacional', 'Algemas', 0, 1, 'Prende alguém indefeso ou agarrado. Escapar: Acrobacia DT 30.'),
  arpeu: item('operacional', 'Arpéu', 0, 1, 'Gancho com corda. Prender: Pontaria DT 15. +5 em Atletismo para subir.'),
  bandoleira: item('operacional', 'Bandoleira', 1, 1, '1x por rodada, saca ou guarda um item como ação livre.'),
  binoculos: item('operacional', 'Binóculos', 0, 1, '+5 em Percepção para observar coisas distantes.'),
  bloqueadorDeSinal: item('operacional', 'Bloqueador de sinal', 1, 1, 'Impede celulares e rádios em alcance médio.'),
  cicatrizante: item('operacional', 'Cicatrizante', 1, 1, 'Ação padrão: cura 2d8+2 PV em você ou num ser adjacente.'),
  corda: item('operacional', 'Corda', 0, 1, '10 metros. +5 em Atletismo para descer.'),
  equipamentoDeSobrevivencia: item('operacional', 'Equipamento de sobrevivência', 0, 2, '+5 em Sobrevivência para acampar e se orientar.'),
  lanternaTatica: item('operacional', 'Lanterna tática', 1, 1, 'Ação de movimento: ofusca um ser em alcance curto por 1 rodada.'),
  mascaraDeGas: item('operacional', 'Máscara de gás', 0, 1, '+10 em Fortitude contra efeitos de respiração.'),
  mochilaMilitar: item('operacional', 'Mochila militar', 1, 0, 'Não ocupa espaço e aumenta a capacidade de carga em 2.'),
  oculosDeVisaoTermica: item('operacional', 'Óculos de visão térmica', 1, 1, 'Eliminam a penalidade por camuflagem.'),
  peDeCabra: item('operacional', 'Pé de cabra', 0, 1, '+5 em Força para arrombar. Em combate, conta como bastão.'),
  pistolaDeDardos: item('operacional', 'Pistola de dardos', 1, 1, '2 cargas. Alvo inconsciente até o fim da cena (Fortitude DT Agi reduz).'),
  pistolaSinalizadora: item('operacional', 'Pistola sinalizadora', 0, 1, '2 cargas. Como arma: curto, 2d6 de fogo.'),
  soqueira: item('operacional', 'Soqueira', 0, 1, '+1 no dano desarmado.'),
  sprayDePimenta: item('operacional', 'Spray de pimenta', 1, 1, '2 usos. Ser adjacente fica cego por 1d4 rodadas (Fortitude DT Agi evita).'),
  taser: item('operacional', 'Taser', 1, 1, '2 usos. Ser adjacente: 1d6 de eletricidade e atordoado 1 rodada (Fortitude DT Agi evita).'),
  trajeHazmat: item('operacional', 'Traje hazmat', 1, 2, '+5 contra efeitos ambientais e RD 10 a químico.'),

  // Paranormais
  amarras: item('paranormal', 'Amarras', 2, 1, 'Cordas de um elemento: prendem criaturas vulneráveis a ele.'),
  cameraDeAura: item('paranormal', 'Câmera de aura paranormal', 2, 1, 'Ação padrão + 1 PE: a foto revela auras paranormais.'),
  componentes: item('paranormal', 'Componentes ritualísticos', 0, 1, 'Necessários para conjurar rituais do elemento.'),
  emissorDePulsos: item('paranormal', 'Emissor de pulsos paranormais', 2, 1, 'Ação completa + 1 PE: atrai criaturas de um elemento e afasta as do oposto.'),
  escutaDeRuidos: item('paranormal', 'Escuta de ruídos paranormais', 2, 1, 'Ação completa + 2 PE: grava ruídos; ouvir dá +5 em Ocultismo.'),
  medidorDeMembrana: item('paranormal', 'Medidor de estabilidade da membrana', 2, 1, 'Agente treinado em Ocultismo avalia a Membrana de uma área.'),
  scanner: item('paranormal', 'Scanner de manifestação paranormal', 2, 1, 'Ação padrão, 1 PE por rodada: aponta manifestações de um elemento.'),

  ...ITENS_SAH,
};