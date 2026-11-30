/*
 * Sorteador de ideias do Roteiro (o botão ⚄ ao lado dos campos): tabelas no tom de uma
 * investigação paranormal no Brasil. Cada sorteio evita repetir o que já está no campo.
 */
const TABELAS = {
  resumo: [
    'Desaparecimentos em série numa cidade do interior ligados a uma festa religiosa.',
    'Uma rádio pirata transmite vozes de pessoas que morreram há décadas.',
    'Um hospital desativado volta a ter pacientes, mas ninguém dá entrada.',
    'Um colecionador compra um objeto amaldiçoado e some com a família.',
    'Uma escola fecha depois que os alunos começam a desenhar o mesmo símbolo.',
    'Corpos aparecem secos, sem uma gota de sangue, às margens de um rio.',
    'Um aplicativo de relacionamentos marca encontros com quem não existe mais.',
    'Uma obra de metrô abre um túnel que não estava em nenhuma planta.',
    'Um vilarejo inteiro esqueceu o próprio nome da noite para o dia.',
    'A queda de energia de um bairro coincide com aparições no mesmo horário.',
  ],
  briefing: [
    'Agentes, há três dias um vilarejo no interior perdeu contato com o resto do mundo. A última ligação durou 40 segundos e era só gente rezando. Vocês saem em uma hora.',
    'Agentes, um caminhão de carga tombou na rodovia e o motorista sumiu. A carga era um único caixote, lacrado com símbolos que a Ordem conhece bem. O caixote está aberto.',
    'Agentes, uma influenciadora transmitiu ao vivo de uma casa abandonada. A live acabou, mas o celular dela continua transmitindo — e há alguém novo no quadro.',
    'Agentes, o delegado de uma cidade pequena pediu ajuda e depois negou ter ligado. A gravação da ligação tem a voz dele. Descubram quem fez o pedido.',
    'Agentes, um navio pesqueiro voltou ao porto sem tripulação e com o porão cheio de sal. O capitão foi encontrado em casa, dormindo, e não acorda.',
    'Agentes, uma igreja tombada pelo patrimônio amanheceu com as paredes cobertas de sangue seco. Os padres dizem que é milagre. A Ordem diz que é Ritual.',
    'Agentes, o arquivo de uma universidade pegou fogo e só uma pasta sobreviveu intacta: a de vocês. Ninguém na Ordem sabe como ela chegou lá.',
    'Agentes, as crianças de um bairro inteiro estão sonhando com a mesma porta. Ontem, uma delas abriu. Encontrem a criança antes que a porta feche.',
  ],
  objetivo: [
    'Descobrir a origem do fenômeno e encerrar o Ritual antes da próxima lua cheia.',
    'Resgatar os desaparecidos com vida e conter a criatura responsável.',
    'Recuperar o objeto amaldiçoado e levá-lo para a contenção da Ordem.',
    'Identificar o cultista infiltrado e impedir que ele complete a invocação.',
    'Investigar sem chamar atenção e encobrir o caso para os civis.',
    'Sobreviver até o amanhecer e tirar os civis da área.',
    'Fechar a passagem para o Outro Lado e apagar os rastros do Ritual.',
  ],
  notas: [
    'O fenômeno começou quando alguém da cidade fez um pacto para trazer um parente morto de volta. O parente voltou — errado.',
    'Quem chamou a Ordem é o próprio cultista: ele precisa de pessoas expostas ao paranormal para completar o Ritual.',
    'A criatura não é hostil; está fugindo de algo pior que vem atrás dela.',
    'Há uma segunda célula da Ordem na cidade, mas ela foi corrompida e vai atrapalhar os agentes.',
    'O objeto amaldiçoado é só a chave; o verdadeiro Ritual está gravado na arquitetura do prédio.',
    'A Membrana no lugar está fina: cada uso de Ritual pelos agentes piora a situação.',
    'O prefeito sabe de tudo e está pagando o culto para manter a cidade próspera.',
  ],
  cena: [
    ['Delegacia da cidade', 'Paredes amareladas, um ventilador barulhento e um escrivão que evita olhar nos olhos. O arquivo do caso está trancado “por ordem de cima”.'],
    ['Capela abandonada', 'O teto caiu sobre os bancos. No altar, velas novas, ainda mornas. Alguém esteve aqui há pouco.'],
    ['Hospital desativado', 'Corredores com macas enferrujadas e o cheiro de éter que não deveria existir depois de 20 anos. Uma luz pisca no terceiro andar.'],
    ['Feira livre de domingo', 'Barulho, gente e cheiro de pastel. No meio da multidão, uma barraca vende amuletos que funcionam de verdade.'],
    ['Casa da vítima', 'Tudo arrumado demais. As fotos da família estão viradas para a parede e o relógio da sala anda para trás.'],
    ['Túnel de manutenção do metrô', 'Concreto úmido, ratos em silêncio e marcas de unha na parede, de baixo para cima.'],
    ['Biblioteca municipal', 'Uma bibliotecária idosa que sabe mais do que diz e uma seção inteira de jornais antigos com as mesmas páginas arrancadas.'],
    ['Sítio no fim da estrada de terra', 'O gado está imóvel, olhando na mesma direção. O cachorro da casa não late.'],
    ['Rádio comunitária', 'Equipamentos dos anos 80 ainda ligados. No ar, uma estática que às vezes forma palavras.'],
    ['Cemitério da cidade', 'Covas abertas de dentro para fora e um coveiro que diz que “eles sempre voltam nessa época”.'],
  ],
  revelacao: [
    'O padre é o líder do culto.',
    'Os desaparecidos ainda estão vivos, presos do Outro Lado.',
    'A criatura foi invocada por acidente durante uma brincadeira de adolescentes.',
    'O Ritual precisa de uma última vítima: alguém do grupo dos agentes.',
    'O objeto amaldiçoado está escondido dentro da própria delegacia.',
    'A primeira vítima nunca morreu: ela é quem conduz o Ritual.',
    'O fenômeno se repete a cada 30 anos, sempre na mesma data.',
    'O símbolo nas paredes é um mapa para o local do Ritual final.',
  ],
  pista: [
    'Diário rasgado com símbolos de Sangue nas margens.',
    'Recibo de compra de 40 velas pretas, pago em dinheiro.',
    'Fotografia antiga em que uma das pessoas não envelheceu.',
    'Gravação de câmera de segurança com 3 minutos apagados.',
    'Marcas de queimadura em forma de sigilo no chão de madeira.',
    'Testemunha que viu “um homem de terno” sair da casa às 3h.',
    'Mapa da cidade com cinco pontos ligados por linhas a lápis.',
    'Mensagem no celular da vítima enviada depois da morte dela.',
    'Livro de registro da igreja com uma página escrita de trás para frente.',
    'Cheiro de ferrugem que fica mais forte perto do porão.',
    'Ficha médica com um diagnóstico que não existe.',
    'Anel de formatura com o nome de alguém que nunca estudou ali.',
  ],
  sabe: [
    'Viu a vítima discutindo com alguém na noite em que ela sumiu.',
    'Sabe onde fica a entrada escondida do porão.',
    'Reconhece o símbolo: o avô desenhava igual antes de morrer.',
    'Sabe que a primeira vítima tinha uma dívida com o prefeito.',
    'Ouviu cânticos vindos da mata nas últimas três noites.',
  ],
  esconde: [
    'Participou do primeiro Ritual, anos atrás, e fugiu.',
    'Está sendo pago para atrasar a investigação.',
    'Tem um parente entre os desaparecidos e quer resolver sozinho.',
    'Foi marcado pelo Outro Lado e esconde a marca no braço.',
    'Sabe quem é o cultista, mas tem medo de morrer se contar.',
  ],
  reacao: [
    'Desconfiado; só fala se os agentes mostrarem que sabem de algo.',
    'Nervoso e falante demais; mente quando pressionado.',
    'Hostil; manda os agentes embora e chama a polícia.',
    'Prestativo, mas leva os agentes para uma armadilha.',
    'Assustado; fala tudo se os agentes prometerem proteção.',
    'Religioso; acha que os agentes são o castigo que esperava.',
  ],
  confronto: [
    'Emboscada na capela',
    'O porão do hospital',
    'Cerco no sítio',
    'Perseguição no túnel',
    'O último Ritual',
    'A noite no cemitério',
  ],
  tatica: [
    'Ataca quem estiver sozinho; foge para a escuridão quando fica com metade da vida.',
    'Os cultistas protegem o líder enquanto ele termina o Ritual; se ele cair, eles se rendem.',
    'Aparece e some entre as rodadas; só pode ser ferida quando está à luz.',
    'Imita a voz de um aliado para separar o grupo antes de atacar.',
    'Luta até a morte, mas cada golpe que recebe fortalece quem está perto dela.',
    'Prefere fugir a lutar; só ataca se for encurralada.',
  ],
  climax: [
    'No alto da torre da igreja, o culto começa o Ritual final enquanto a cidade inteira dorme sem conseguir acordar.',
    'A passagem para o Outro Lado se abre no meio da praça; os agentes têm 5 rodadas para fechá-la.',
    'A criatura toma o corpo de um aliado; derrotá-la sem matar o hospedeiro exige outro caminho.',
    'O cultista oferece um acordo: ele devolve os desaparecidos em troca de um dos agentes.',
    'O prédio desaba enquanto os agentes tentam tirar os civis e conter a ameaça ao mesmo tempo.',
  ],
  sucesso: [
    'Os desaparecidos voltam, confusos, sem lembrar de nada. A cidade segue como se nada tivesse acontecido.',
    'O Ritual é desfeito e a Ordem fecha o caso; um dos civis pede para entrar para a Ordem.',
    'A ameaça é contida, mas um símbolo novo aparece em outra cidade na semana seguinte.',
  ],
  fracasso: [
    'O Ritual se completa: a cidade some do mapa e a Ordem perde contato com a região.',
    'A criatura escapa e passa a caçar os agentes nas próximas missões.',
    'O culto ganha um novo membro: alguém que os agentes protegeram.',
  ],
  recompensas: [
    '+5% de NEX, +10 de Prestígio e um item de categoria I.',
    '+5% de NEX e acesso a um ritual novo de 1º círculo.',
    '+10 de Prestígio e um contato na polícia local.',
    '+5% de NEX e o objeto amaldiçoado para estudo (com risco).',
  ],
};

const um = (lista, atual) => {
  const opcoes = lista.filter((x) => JSON.stringify(x) !== JSON.stringify(atual));
  const de = opcoes.length ? opcoes : lista;
  return de[Math.floor(Math.random() * de.length)];
};

/** Sorteia uma ideia da tabela (cena volta [nome, descricao]) */
export const sortear = (tabela, atual) => um(TABELAS[tabela], atual);
