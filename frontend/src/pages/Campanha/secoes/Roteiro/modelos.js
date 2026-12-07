import { dadosCompletos, novoId } from './missao';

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
    gancho: { ...m.gancho, notas: '' },
    cenas,
    revelacoes,
    pistas,
    confrontos: [{ ...m.confronto, cenaId: cenas.at(-1)?.id ?? null }],
    climax: m.climax,
  });
}
