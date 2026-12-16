import { dadosCompletos, novoConfronto, novoId } from './missao';

/*
 * Modelos de missão (ao criar): a estrutura pronta — cenas, revelações e pistas já ligadas
 * (3 pistas por revelação, espalhadas pelas cenas) — com textos de exemplo para trocar.
 * Cada pista é [texto, cena (índice), revelação (índice), perícia, dt].
 */
const MODELOS = [
  {
    id: 'investigacao',
    nome: 'Investigação clássica',
    dica: 'Crime paranormal, suspeitos e um culto por trás',
    resumo: 'Uma morte estranha leva a um culto escondido na cidade.',
    gancho: {
      texto: 'Agentes, uma morte sem explicação numa cidade pequena. A polícia arquivou como acidente; a Ordem não. Descubram o que aconteceu.',
      objetivo: 'Descobrir quem está por trás da morte e impedir o próximo Ritual.',
    },
    cenas: [
      ['Local do crime', 'Onde o corpo foi encontrado. O que a polícia deixou passar.'],
      ['Casa da vítima', 'A vida da vítima: o que ela escondia.'],
      ['Arquivo ou biblioteca', 'O passado da cidade: o fenômeno já aconteceu antes.'],
      ['Esconderijo do culto', 'Onde o Ritual é preparado.'],
    ],
    revelacoes: ['Não foi acidente: foi um Ritual.', 'Quem é o cultista.', 'Onde e quando será o próximo Ritual.'],
    pistas: [
      ['Marcas de sigilo queimadas no chão', 0, 0, 'ocultismo', 15],
      ['O corpo não tem sangue', 0, 0, 'medicina', 15],
      ['Agenda da vítima com um encontro marcado à meia-noite', 1, 0, 'investigacao', 10],
      ['Carta ameaçadora assinada com uma inicial', 1, 1, 'investigacao', 15],
      ['Testemunha que viu alguém sair da casa', 1, 1, 'diplomacia', 15],
      ['Foto antiga com o mesmo rosto de hoje', 2, 1, 'percepcao', 15],
      ['Jornal antigo: mortes iguais há 30 anos, na mesma data', 2, 2, 'investigacao', 10],
      ['Mapa com pontos marcados pela cidade', 3, 2, 'percepcao', 15],
      ['Calendário lunar com uma data circulada', 3, 2, 'ocultismo', 10],
    ],
    confronto: { nome: 'O Ritual interrompido', tatica: 'Os cultistas protegem o líder enquanto ele termina o Ritual; se ele cair, eles fogem.' },
    climax: {
      texto: 'Os agentes chegam ao local do Ritual enquanto ele começa.',
      sucesso: 'O Ritual é interrompido e o culto é desfeito.',
      fracasso: 'O Ritual se completa e algo atravessa a Membrana.',
      recompensas: '+5% de NEX e +10 de Prestígio.',
    },
  },
  {
    id: 'cacada',
    nome: 'Caçada',
    dica: 'Uma criatura solta: rastrear, descobrir a fraqueza, abater',
    resumo: 'Uma criatura do Outro Lado está caçando na região.',
    gancho: {
      texto: 'Agentes, ataques de animal na região — só que nenhum animal faz aquilo. Encontrem a criatura antes que ela encontre mais alguém.',
      objetivo: 'Rastrear a criatura, descobrir a fraqueza dela e abatê-la.',
    },
    cenas: [
      ['Local do último ataque', 'Rastros, sangue e o que a criatura deixou para trás.'],
      ['Sobrevivente', 'Alguém que viu a criatura e escapou.'],
      ['Origem da criatura', 'Onde ela surgiu (e por quê).'],
      ['Toca', 'Onde a criatura se esconde de dia.'],
    ],
    revelacoes: ['Que criatura é essa.', 'A fraqueza dela.', 'Onde ela se esconde.'],
    pistas: [
      ['Rastros que mudam de forma no meio do caminho', 0, 0, 'sobrevivencia', 15],
      ['Garras deixadas na madeira', 0, 0, 'ocultismo', 15],
      ['Relato do sobrevivente: "ela não gosta de luz"', 1, 1, 'diplomacia', 10],
      ['O sobrevivente tem uma marca que arde perto de sal', 1, 1, 'medicina', 15],
      ['Desenho da criatura feito por uma criança', 1, 0, 'percepcao', 10],
      ['Livro de rituais com a invocação dela', 2, 1, 'ocultismo', 20],
      ['Mapa dos ataques: todos perto do rio', 2, 2, 'investigacao', 15],
      ['Cheiro de enxofre vindo da mata', 3, 2, 'percepcao', 15],
      ['Ossos de animais empilhados na entrada da caverna', 3, 2, 'sobrevivencia', 10],
    ],
    confronto: { nome: 'A toca', tatica: 'Ataca quem estiver sozinho e foge para a escuridão quando fica com metade da vida.' },
    climax: {
      texto: 'Os agentes encaram a criatura no território dela.',
      sucesso: 'A criatura é abatida e os ataques param.',
      fracasso: 'A criatura escapa e passa a caçar os agentes.',
      recompensas: '+5% de NEX e partes da criatura para estudo.',
    },
  },
  {
    id: 'sobrevivencia',
    nome: 'Sobrevivência',
    dica: 'Presos num lugar até o amanhecer, a ameaça cercando',
    resumo: 'Os agentes ficam presos num lugar isolado com algo lá dentro.',
    gancho: {
      texto: 'Agentes, investigação de rotina num lugar isolado. Quando vocês entram, a porta não abre mais. O sinal some. A noite vai ser longa.',
      objetivo: 'Sobreviver até o amanhecer e descobrir como sair.',
    },
    cenas: [
      ['A chegada', 'O lugar ainda parece normal. Por pouco tempo.'],
      ['O primeiro sinal', 'Algo está errado: um civil some, as luzes falham.'],
      ['O refúgio', 'Um lugar seguro, por enquanto, para planejar.'],
      ['A saída', 'O caminho para fora, e o que guarda ele.'],
    ],
    revelacoes: ['O que prende todos aqui.', 'Como quebrar o que os prende.', 'Quem (ou o quê) está caçando.'],
    pistas: [
      ['Todos os relógios pararam às 3h33', 0, 0, 'percepcao', 10],
      ['Sigilo pintado embaixo do tapete da entrada', 0, 0, 'ocultismo', 15],
      ['Diário de um morador anterior que também ficou preso', 2, 1, 'investigacao', 15],
      ['O sigilo perde força quando é molhado com sangue', 2, 1, 'ocultismo', 20],
      ['Um civil sabe a palavra que abre a porta', 2, 1, 'diplomacia', 15],
      ['Arranhões nas paredes, cada vez mais perto', 1, 2, 'percepcao', 10],
      ['O civil desaparecido volta, mas não é mais ele', 1, 2, 'intuicao', 15],
      ['Sombra que se move contra a luz', 3, 2, 'percepcao', 15],
      ['Gravação antiga explicando o que aconteceu ali', 3, 0, 'tecnologia', 15],
    ],
    confronto: { nome: 'A última porta', tatica: 'Aparece e some entre as rodadas; só pode ser ferida à luz.' },
    climax: {
      texto: 'O amanhecer está perto, mas a ameaça bloqueia a saída.',
      sucesso: 'Os agentes saem com os civis e o lugar é selado.',
      fracasso: 'Alguém fica para trás, preso para sempre.',
      recompensas: '+5% de NEX e +10 de Prestígio.',
    },
  },
  {
    id: 'infiltracao',
    nome: 'Infiltração',
    dica: 'Entrar no culto ou numa festa sem levantar suspeita',
    resumo: 'Os agentes se infiltram num grupo para descobrir o que ele planeja.',
    gancho: {
      texto: 'Agentes, um grupo fechado está recrutando na cidade, e os recrutas somem depois de um mês. Entrem, descubram o plano e saiam vivos.',
      objetivo: 'Descobrir o plano do grupo sem ser descoberto e impedir o Ritual.',
    },
    cenas: [
      ['O convite', 'Como entrar: o recrutador e o teste de confiança.'],
      ['A reunião', 'O grupo por dentro: rituais, regras e hierarquia.'],
      ['A sala proibida', 'O que só os de dentro do círculo podem ver.'],
      ['A cerimônia', 'O grande evento do grupo.'],
    ],
    revelacoes: ['Quem lidera o grupo de verdade.', 'O que acontece com os recrutas.', 'O que a cerimônia vai invocar.'],
    pistas: [
      ['O recrutador obedece alguém por mensagem', 0, 0, 'investigacao', 15],
      ['Anel com o mesmo símbolo de um político local', 1, 0, 'percepcao', 15],
      ['Um membro antigo fala demais depois do vinho', 1, 0, 'enganacao', 15],
      ['Lista de recrutas com nomes riscados', 2, 1, 'crime', 15],
      ['Roupas dos desaparecidos guardadas numa caixa', 2, 1, 'percepcao', 10],
      ['Recruta novo com olhos vazios e sem memória', 1, 1, 'medicina', 15],
      ['Planta do salão com um círculo no centro', 2, 2, 'investigacao', 15],
      ['Cântico ensaiado que é parte de um Ritual de Medo', 3, 2, 'ocultismo', 20],
      ['Convite com data e hora da cerimônia', 0, 2, 'percepcao', 10],
    ],
    confronto: { nome: 'A cerimônia', tatica: 'Os fiéis protegem o líder; se o disfarce cair, todos atacam de uma vez.' },
    climax: {
      texto: 'A cerimônia começa e os agentes precisam agir de dentro.',
      sucesso: 'O Ritual é sabotado e o líder é exposto.',
      fracasso: 'Os agentes são descobertos e viram parte da cerimônia.',
      recompensas: '+5% de NEX e um contato infiltrado no culto.',
    },
  },
  {
    id: 'natal',
    nome: 'One-shot de Natal: O Conto do Solstício Frio',
    dica: 'Véspera de Natal, nevasca, casa da vovó e monstros do livro (NEX 5%)',
    resumo: 'Véspera de Natal numa casa isolada pela neve: o Livro de Contos do Solstício Frio ganhou vida.',
    gancho: {
      texto: 'Véspera de Natal, anos 90. Seus pais saíram para buscar os últimos itens da ceia e ficaram presos no trânsito congelado, deixando um bilhete na geladeira. Na casa da Vó Neide, a lareira crepita e a árvore pisca. A vovó, cada vez mais esquecida, pegou o empoeirado Livro de Contos do Solstício Frio e começou a ler em voz alta. Antes de terminar, caiu em sono profundo na poltrona. Então o relógio de pêndulo para, o frio atravessa as frestas e barulhos pequenos começam a vir da cozinha.',
      objetivo: 'Recuperar as 3 Páginas Rasgadas do livro, proteger a Vó Neide e selar o conto antes da meia-noite.',
      notas: [
        'JOGADORES: 5 crianças/jovens, NEX 5%. Tom: Esqueceram de Mim + Ordem Paranormal (furtividade, trabalho em equipe, armadilhas improvisadas).',
        'ATOS: 1) Despertar na cozinha (Biscoitos de Gengibre). 2) Patrulha do andar de cima (Soldados Quebra-Nozes). 3) Descida ao escuro (porão e área externa). 4) Clímax: o Rei do Inverno na Sala de Estar.',
        'EVENTO DA VÓ NEIDE: acorda zonza achando que esqueceu algo no forno e vai para a cozinha. Distrair com Diplomacia/Enganação DT 12, ou limpar o caminho antes.',
        'PUZZLES (crie em Puzzles): 1) Relógio de Pêndulo, Sala de Estar: 23:55 → Página I + Chave de Latão (sem tempo; 3 erros atraem 1 Biscoito). 2) Caixa de Música, Quarto da Vó: 1954 (ou a Chave) → Página II (3 min reais; erros/tempo atraem Quebra-Nozes). 3) Quadro de Disjuntores, Porão: VERMELHO VERDE DOURADO → Página III + luzes (2 min; erros causam 1d4 elétrico + Biscoito). 4) Baú dos Tios, Quarto dos Brinquedos (opcional): 8535 → Caderno da Vó + doces (sem penalidade).',
        'MEDIDOR DE RUÍDO (0 a 3): Passo Cauteloso (metade do deslocamento) não pede teste fora da linha de visão; correr = Furtividade DT 12 ou +1 Ruído. 0 Silêncio: patrulha fixa. 1 Estalo: monstros do andar em alerta (+2 Percepção). 2 Barulho alto: atrai inimigos próximos. 3 Alarme: combate aberto no andar. Walkie-Talkies falam entre andares com 0 Ruído; Cobertores Pesados dão +5 em Furtividade para abafar sons.',
        'ARMADILHAS (1 ação completa + teste DT 10–14): Escada Escorregadia (óleo/bolinhas, DT 10; Reflexos DT 13 ou Prostrado e 1d6). Pêndulo de Tinta (latas + corda, DT 12; ataque 1d20+6: 2d6 de impacto, empurra 1,5m, Cega 1 rodada). Fio de Tropeço (barbante/mangueira, DT 10; Reflexos DT 12 ou Prostrado). Barricada de Porta (móveis + martelo e pregos, DT 12; 25 PV, arrombar DT 16). Linha de Sal/Farinha (DT 10; revela inimigos; sal causa 1d6 ao cruzar e barra passagem). Maçarico de Batente (desodorante + isqueiro + fita, DT 14; cone de 3m, 2d8 de fogo, Reflexos DT 13 reduz à metade). Cortina Rede (cortina/cobertor, DT 11; criatura Pequena Enredada por 1 turno).',
        'COMBATE (NEX 5%): Emboscada (atacar ou ativar armadilha em alvo desprevenido) dá +2d20 (pega o maior) no primeiro teste. Biscoitos de Gengibre: dobro de dano de água/líquidos (perdem metade do movimento) e fogo. Quebra-Nozes: RD 2 contra corte; vulneráveis a impacto (taco, pá, rolo) e quedas (gastam 1 turno para levantar). Rei do Inverno: imune a dano comum até atravessar Sal Grosso ou sofrer fogo/luz refletida no espelho.',
        'MÚSICA SUGERIDA POR CENA (escolha as playlists no painel Música): Sala e Hall: natalina suave que vai ficando estranha. Cozinha: caixinha de música distorcida. Corredor e quartos: tensão baixa, passos. Porão: drone grave e escuro. Área externa: vento e nevasca. Clímax: orquestra tensa com coral.',
      ].join('\n\n'),
    },
    cenas: [
      ['Sala de Estar', 'Lareira crepitando, cesto de lenha, atiçador de ferro, filtro de barro, árvore de Natal piscando e a poltrona de veludo onde a Vó Neide dorme, com o livro aberto na mesa de centro. Relógio de Pêndulo: Puzzle 1 (23:55). Aqui acontece o clímax.'],
      ['Hall de Entrada', 'Porta principal bloqueada pela neve, cabideiro, aparador e a escadaria em L, o ponto ideal para armadilhas (óleo, bolinhas de gude, fio de tropeço).'],
      ['Cozinha', 'Fogão a lenha e a gás, bancada com a massa de biscoito, rolo de massa, frigideira, garrafa térmica de chocolate quente e o Recado na Geladeira. A massa ganha vida: Biscoitos de Gengibre.'],
      ['Despensa', 'Cômodo estreito com sacos de Sal Grosso, farinha, galões de óleo e vinagre, conservas e vassouras.'],
      ['Corredor Superior', 'Crucifixo, armário de roupas de cama (Cobertores Pesados), retratos de família (1954) e o telefone antigo com secretária eletrônica. Os Soldados Quebra-Nozes patrulham aqui.'],
      ['Quarto da Vó Neide', 'Penteadeira com o Espelho de Prata de Mão e a Caixa de Música (Puzzle 2: 1954 ou a Chave de Latão), oratório com Velas Benzidas e Terço, cama de casal e guarda-roupa.'],
      ['Quarto dos Brinquedos', 'Escrivaninha com 2 Walkie-Talkies, 2 Lanternas e pote de Bolinhas de Gude; Taco de Beisebol, Estilingue, skate, Fita Cassete (1994) e o Baú dos Tios (Puzzle 4: 8535, opcional).'],
      ['Banheiro', 'Janela trincada, cortina da banheira, armário de espelho com Kit de Primeiros Socorros, álcool e desodorante aerosol.'],
      ['Porão', 'Escada de madeira, Quadro de Disjuntores (Puzzle 3: VERMELHO VERDE DOURADO), bancada com martelo e pregos, latas de tinta, mangueira, lenha e fogos velhos. Um ninho de Biscoitos sabota a luz.'],
      ['Área Externa', 'Varanda dos fundos, pilha de Lenha Seca, poço de pedra, varal congelado, pegadas gigantes na neve e o galpão com a Pá de Jardinagem. Batidas na porta dos fundos imitam a voz dos pais.'],
    ],
    revelacoes: [
      'As 3 Páginas Rasgadas selam o conto.',
      'A fraqueza do Rei do Inverno: Chama Dourada e luz refletida.',
      'O que fere os Biscoitos e os Quebra-Nozes.',
    ],
    pistas: [
      ['Página Rasgada I, dentro do Relógio de Pêndulo (hora certa: 23:55) com a Chave Pequena de Latão', 0, 0, 'investigacao', 12],
      ['Página Rasgada II, na Caixa de Música do quarto da Vó (1954)', 5, 0, 'investigacao', 12],
      ['Página Rasgada III, atrás do Quadro de Disjuntores no porão', 8, 0, 'tecnologia', 12],
      ['O livro aberto: o encerramento do conto deve ser lido diante da Chama Dourada', 0, 1, 'ocultismo', 12],
      ['Fita Cassete (1994): uma gravação avisa que sal e fogo ferem o Rei do Inverno', 6, 1, 'investigacao', 10],
      ['Pegadas gigantes na neve ao redor do poço e do galpão', 9, 1, 'sobrevivencia', 12],
      ['Receita de Biscoitos (1954) e o Recado na Geladeira: biscoito de gengibre odeia água e fogo', 2, 2, 'investigacao', 10],
      ['Caderno do Clube Anti-Monstros: soldados de madeira caem e batem mal em impacto', 6, 2, 'investigacao', 10],
      ['A melodia da Caixa de Música é o que atrai os Quebra-Nozes', 5, 2, 'percepcao', 12],
    ],
    confrontos: [
      { nome: 'Biscoitos de Gengibre', tatica: 'Vasculham a cozinha e a despensa atrás de açúcar e fogo. Dobro de dano de água e fogo; líquidos reduzem o movimento à metade. Um ninho no porão sabota a luz.', cena: 2 },
      { nome: 'Soldados Quebra-Nozes', tatica: 'Patrulham o corredor atraídos pela melodia. RD 2 contra corte; vulneráveis a impacto e quedas (gastam 1 turno para levantar). Atrair para a escadaria armadilhada.', cena: 4 },
      { nome: 'O Rei do Inverno', tatica: 'Estoura a janela perto da meia-noite para apagar a lareira e congelar a Vó Neide. Imune a dano comum até atravessar Sal Grosso ou sofrer fogo/luz refletida. As luzes hipnóticas controlam a mente: o Espelho de Prata (2 PE + Ocultismo DT 12) deixa o Rei Ofuscado.', cena: 0 },
    ],
    climax: {
      texto: 'Faltando minutos para a meia-noite a temperatura despenca e o Rei do Inverno entra pela janela. Ritual final: (1) proteger a Vó Neide com Sal Grosso + Velas Benzidas em volta da poltrona (Zona Segura); (2) criar a Chama Dourada jogando Sal Grosso nas brasas; (3) usar o Espelho de Prata para refletir a lareira nos olhos do Rei; (4) com as 3 páginas no livro, bater o livro com força e ler o encerramento diante da Chama Dourada.',
      sucesso: 'Vitória plena: o livro se fecha com um clarão quente, o Rei e os lacaios se desfazem em neve e migalhas, a tempestade cessa à meia-noite e os pais chegam com a ceia. A Vó Neide acorda sem lembrar de nada. Vitória parcial: o conto é selado, mas a lareira apagou ou um cômodo foi destruído; a casa fica congelada até o amanhecer e a Vó precisa de cuidados médicos, com uma cicatriz paranormal do inverno.',
      fracasso: 'A meia-noite passa sem o selamento e a casa é engolida pela nevasca eterna do livro.',
      recompensas: '+5% de NEX para quem sobreviveu e um Natal para lembrar.',
    },
  },
];

export const LISTA_MODELOS = MODELOS.map(({ id, nome, dica }) => ({ id, nome, dica }));

/** Os dados de uma missão nova a partir do modelo (ids novos; sem modelo = em branco) */
export function missaoDoModelo(id) {
  const m = MODELOS.find((x) => x.id === id);
  if (!m) return dadosCompletos();
  const cenas = m.cenas.map(([nome, descricao]) => ({ id: novoId(), nome, descricao, mapaId: null, fichas: [] }));
  const revelacoes = m.revelacoes.map((texto) => ({ id: novoId(), texto }));
  const pistas = m.pistas.map(([texto, c, r, pericia, dt]) => ({
    id: novoId(), texto, cenaId: cenas[c].id, pericia, dt: String(dt), revelacaoId: revelacoes[r].id,
  }));
  return dadosCompletos({
    resumo: m.resumo,
    gancho: { notas: '', ...m.gancho },
    cenas,
    revelacoes,
    pistas,
    confrontos: (m.confrontos ?? [{ ...m.confronto, cena: null }]).map(({ cena, ...c }) => novoConfronto({ ...c, cenaId: (cena == null ? cenas.at(-1) : cenas[cena])?.id ?? null })),
    climax: m.climax,
  });
}
