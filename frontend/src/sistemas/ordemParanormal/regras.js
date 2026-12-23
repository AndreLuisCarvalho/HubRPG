// Como o sistema CALCULA. Funções puras: recebem dados, devolvem resultado.
import {
  ATRIBUTOS, CLASSES, CONTAGENS, CUSTO_POR_CIRCULO, ESCUDO, ESTAGIOS, GRAUS, HABILIDADES_SOBREVIVENTE, NEX,
  ORIGENS, PERICIAS, PROTECOES, RECURSOS, ELEMENTOS, TAMANHOS, TREINAMENTO_ESPECIAL,
} from './modelo';
import { TRILHAS } from './trilhas';
import { PODERES } from './poderes';
import { ferimentosNoAtributo, usaRegrasMedo } from './medo';

/* ---------- NPC simples ---------- */
// Gente comum: identidade, personalidade e um combate resumido (sem classe, NEX ou atributos).
// Tudo do combate fica em dados.npc, separado dos campos da ficha completa.
export const ehNpcSimples = (dados) => dados?.modelo === 'simples';

export function npcSimplesInicial({ papel = '' } = {}) {
  return {
    modelo: 'simples',
    papel,
    local: '',
    personalidade: '',
    motivacao: '',
    npc: { pv: 10, pvMax: 10, defesa: 10, ataques: [], pericias: [] },
  };
}

// "Transformar em agente": a ficha completa nasce mantendo o que já foi escrito.
// Personalidade e motivação vão para as Notas; os ataques vão para a aba Ataques;
// papel e local continuam em dados.
export function npcParaAgente(dados) {
  const base = fichaInicial();
  const ataques = (dados.npc?.ataques ?? [])
    .filter((a) => a.nome || a.dano)
    .map((a, i) => ({ id: a.uid ?? `npc-${i}`, nome: a.nome, teste: a.teste, dano: a.dano, especial: '' }));
  return {
    ...base,
    ...dados,
    modelo: 'agente',
    ataques: dados.ataques?.length ? dados.ataques : ataques,
    notas: {
      ...base.notas,
      personalidade: dados.personalidade ?? '',
      objetivos: dados.motivacao ?? '',
    },
  };
}

/* ---------- Monstro (ameaça) ---------- */
// Ficha no formato do bloco do livro. "base" é um monstro do catálogo (monstros/) ou nada (do zero).
export const ehMonstro = (dados) => dados?.modelo === 'monstro';

// Linhas importadas ganham uma chave fixa (as novas usam novoUid, aleatório: não colidem)
const comUid = (lista = [], prefixo) => lista.map((item, i) => ({ uid: `${prefixo}${i}`, ...item }));

export function monstroInicial(base = {}) {
  return {
    modelo: 'monstro',
    elemento: base.elemento ?? '',
    descritores: base.descritores ?? [],
    tipo: base.tipo ?? 'Criatura',
    tamanho: base.tamanho ?? 'medio',
    vd: base.vd ?? 20,
    descricao: base.descricao ?? '',
    presenca: base.presenca ?? { dt: 15, dano: '2d6', nex: '' },
    sentidos: base.sentidos ?? { percepcao: '1d20', iniciativa: '1d20', extra: '' },
    defesa: base.defesa ?? 15,
    fortitude: base.fortitude ?? '1d20',
    reflexos: base.reflexos ?? '1d20',
    vontade: base.vontade ?? '1d20',
    pvMax: base.pv ?? 30,
    pv: base.pv ?? 30,
    resistencias: base.resistencias ?? '',
    vulnerabilidades: base.vulnerabilidades ?? '',
    imunidades: base.imunidades ?? '',
    atributos: base.atributos ?? { agi: 1, for: 1, int: 1, pre: 1, vig: 1 },
    pericias: base.pericias ?? '',
    deslocamento: base.deslocamento ?? '9m (6q)',
    habilidades: comUid(base.habilidades, 'h'),
    ataques: comUid(base.ataques, 'a'),
    acoes: comUid(base.acoes, 'c'),
    enigma: base.enigma ?? '',
    // De onde veio (para mostrar "Livro p. 182"); monstro feito do zero não tem
    fonte: base.id ? { catalogo: base.id, pagina: base.pagina, ...(base.livro && { livro: base.livro }) } : null,
  };
}

const vidaSimples = (dados) => (ehMonstro(dados)
  ? { pv: dados.pv ?? 0, pvMax: dados.pvMax ?? 0 }
  : { pv: dados.npc?.pv ?? 0, pvMax: dados.npc?.pvMax ?? 0 });

export function fichaInicial({ classe = 'combatente', jogador = '', origem = '', trilha = '', modelo, papel, base } = {}) {
  if (modelo === 'monstro') return monstroInicial(base);
  if (modelo === 'simples') return npcSimplesInicial({ papel });
  return {
    ...(papel && { papel }),
    classe,
    nex: 5,
    ...(classe === 'sobrevivente' && { estagio: 1 }),
    origem,
    jogador,
    trilha: TRILHAS[trilha]?.classe === classe ? trilha : '',
    atributos: { agi: 1, for: 1, int: 1, pre: 1, vig: 1 },
    pericias: periciasDaOrigem({}, '', origem),   // já nasce com as perícias da origem
    periciasOutros: {},
    kits: {},
    atuais: {},
    temporarios: {},
    contagens: {},
    defesa: { equipamento: 0, outros: 0 },
    deslocamento: 9,
    ataques: [],
    rituais: [],
    protecao: '',
    resistencias: '',
    proficiencias: '',
    notas: { aparencia: '', personalidade: '', historia: '', objetivos: '' },
  };
}

// NEX 5% = 0 níveis extras, 10% = 1, ..., 99% = 19
const niveisExtras = (nex) => Math.max(NEX.indexOf(nex), 0);

/* ---------- Trilha ---------- */
// Só vale trilha da classe atual e a partir do NEX 10% (fichas antigas podem ter texto livre)
export function dadosDaTrilha(dados) {
  const trilha = TRILHAS[dados.trilha];
  return trilha && trilha.classe === dados.classe ? trilha : null;
}

// Habilidades da trilha, marcando quais o NEX (ou o estágio, nas de sobrevivente) já liberou
export function habilidadesDaTrilha(dados) {
  const trilha = dadosDaTrilha(dados);
  const nivel = trilha?.porEstagio ? estagioDe(dados) : dados.nex ?? 5;
  return (trilha?.habilidades ?? []).map((hab) => ({ ...hab, liberada: nivel >= hab.nex }));
}

// "NEX 40%" ou "Estágio 2", conforme a trilha
export const rotuloDoNivel = (trilha, nivel) => (trilha?.porEstagio ? `Estágio ${nivel}` : `NEX ${nivel}%`);

// Soma dos efeitos numéricos das habilidades já liberadas
export function efeitosDaTrilha(dados) {
  // (O +PV do Durão é somado direto no cálculo do sobrevivente, em baseDoSobrevivente)
  const total = { pvPorNex: 0, pericias: {}, cargaComInt: false };
  habilidadesDaTrilha(dados).filter((hab) => hab.liberada && hab.efeitos).forEach(({ efeitos: e }) => {
    total.pvPorNex += e.pvPorNex ?? 0;
    total.cargaComInt ||= Boolean(e.cargaComInt);
    Object.entries(e.pericias ?? {}).forEach(([id, v]) => { total.pericias[id] = (total.pericias[id] ?? 0) + v; });
  });
  return total;
}

/* ---------- Sobrevivente (Sobrevivendo ao Horror) ---------- */
export const ehSobrevivente = (dados) => dados?.classe === 'sobrevivente';
export const estagioDe = (dados) => Math.min(Math.max(Number(dados?.estagio) || 1, 1), ESTAGIOS.length);

// Habilidades de classe do sobrevivente, marcando as que o estágio já liberou
export const habilidadesDoSobrevivente = (estagio) =>
  HABILIDADES_SOBREVIVENTE.map((hab) => ({ ...hab, liberada: estagio >= hab.estagio }));

// PV, PE e SAN de um sobrevivente num estágio (sem origem): 8 + Vig / 2 + Pre / 8, e +2/+1/+2 por estágio
function baseDoSobrevivente(dados, estagio, trilhaId) {
  const classe = CLASSES.sobrevivente;
  const { vig = 0, pre = 0 } = dados.atributos ?? {};
  const subidas = estagio - 1;
  // Durão (a trilha do sobrevivente, guardada à parte depois do Treinamento Especial)
  const durao = trilhaId === 'durao' ? (estagio >= 2 ? 4 : 0) + (estagio >= 3 ? 2 : 0) : 0;
  return {
    pv: classe.pv.inicial + vig + subidas * classe.pv.porEstagio + durao,
    pe: classe.pe.inicial + pre + subidas * classe.pe.porEstagio,
    san: classe.san.inicial + subidas * classe.san.porEstagio,
  };
}

/*
 * Treinamento Especial: o sobrevivente vira NEX 5% da classe escolhida. Guarda em "exSobrevivente"
 * o estágio e a trilha que tinha (os poderes dela continuam valendo) e a nova trilha vem no NEX 10%.
 */
export function treinamentoEspecial(dados, classe) {
  if (!ehSobrevivente(dados) || !TREINAMENTO_ESPECIAL[classe]) return {};
  return {
    classe,
    nex: 5,
    trilha: '',
    exSobrevivente: { estagio: estagioDe(dados), trilha: dados.trilha ?? '' },
  };
}

/* ---------- Poderes ---------- */
// Cada poder escolhido fica salvo como { id, treinou?, bonus? }:
//   treinou = o poder treinou a perícia (ao tirar o poder, ela volta a destreinada)
//   bonus   = a perícia já era treinada, então o poder dá +2 nela
export const poderesEscolhidos = (dados) =>
  (dados.poderes ?? []).filter((e) => PODERES[e.id]).map((e) => ({ ...e, ...PODERES[e.id] }));

// O agente cumpre o pré-requisito? true / false (null = o livro pede algo que a ficha não sabe conferir)
export function cumprePreRequisito(dados, poder) {
  const { req } = poder;
  if (!req) return poder.pre ? null : true;
  const atributosOk = Object.entries(req.atributos ?? {}).every(([id, min]) => (dados.atributos?.[id] ?? 0) >= min);
  const treinoOk = !req.treinada || req.treinada.some((id) => ehTreinada(dados, id));
  return atributosOk && treinoOk && (dados.nex ?? 5) >= (req.nex ?? 0);
}

// Soma dos efeitos numéricos dos poderes (Vitalidade Reforçada, Personalidade Esotérica…)
export function efeitosDosPoderes(dados) {
  const niveis = niveisExtras(dados.nex ?? 5) + 1;
  const total = { pv: 0, pe: 0, pericias: {} };
  const somar = (id, v) => { total.pericias[id] = (total.pericias[id] ?? 0) + v; };
  poderesEscolhidos(dados).forEach((poder) => {
    const e = poder.efeitos ?? {};
    total.pv += (e.pvPorNex ?? 0) * niveis;
    total.pe += (e.peInicial ?? 0) + (e.pePorDezNex ?? 0) * Math.floor(niveis / 2);
    Object.entries(e.pericias ?? {}).forEach(([id, v]) => somar(id, v));
    if (poder.bonus && poder.treina) somar(poder.treina, 2);
  });
  return total;
}

// Escolher e tirar (devolvem só o pedaço de "dados" que mudou)
export function adicionarPoder(dados, id) {
  const poder = PODERES[id];
  if (!poder) return {};
  const novo = { id };
  const mudancas = {};
  if (poder.treina) {
    if (ehTreinada(dados, poder.treina)) novo.bonus = true;
    else {
      novo.treinou = true;
      mudancas.pericias = { ...dados.pericias, [poder.treina]: 'treinado' };
    }
  }
  return { ...mudancas, poderes: [...(dados.poderes ?? []), novo] };
}

export function removerPoder(dados, indice) {
  const lista = [...(dados.poderes ?? [])];
  const [tirado] = lista.splice(indice, 1);
  if (!tirado) return {};
  const treina = PODERES[tirado.id]?.treina;
  // Só destreina se foi o poder que treinou e a perícia não evoluiu depois
  if (tirado.treinou && treina && dados.pericias?.[treina] === 'treinado') {
    const { [treina]: _tirada, ...pericias } = dados.pericias;
    return { poderes: lista, pericias };
  }
  return { poderes: lista };
}

/* ---------- Origem ---------- */
export const dadosDaOrigem = (dados) => ORIGENS[dados.origem] ?? null;

// Fichas antigas guardavam a origem como texto livre: nesse caso mostra o texto
export const nomeDaOrigem = (dados) => dadosDaOrigem(dados)?.nome ?? dados.origem ?? '';

// Números que a origem soma na ficha (Calejado, Cicatrizes, Dedicação, Patrulha…)
export function bonusDaOrigem(dados) {
  const e = dadosDaOrigem(dados)?.efeitos ?? {};
  // O sobrevivente está no NEX 0%: nada que dependa do NEX
  const nex = ehSobrevivente(dados) ? 0 : dados.nex ?? 5;
  const niveis = nex ? niveisExtras(nex) + 1 : 0;                                  // quantos "5% de NEX" já tem
  const nexImpares = NEX.filter((n) => n <= nex && n > 5 && n % 10 === 5).length;  // 15%, 25%…

  return {
    pv: (e.pvPorNex ?? 0) * niveis + (e.pvInicial ?? 0),
    san: (e.sanPorNex ?? 0) * niveis,
    pe: (e.peInicial ?? 0) + (e.pePorNexImpar ?? 0) * nexImpares,
    limitePe: e.limitePe ?? 0,
    defesa: e.defesa ?? 0,
    sanInicialMetade: Boolean(e.sanInicialMetade),
  };
}

// Troca de origem: tira o treino que a origem antiga deu e treina as perícias da nova.
// Só mexe em perícias no grau "treinado": se você evoluiu para veterano/expert, fica.
export function periciasDaOrigem(pericias, origemAntiga, origemNova) {
  const novas = { ...pericias };
  const daNova = ORIGENS[origemNova]?.pericias ?? [];

  (ORIGENS[origemAntiga]?.pericias ?? []).forEach((id) => {
    if (novas[id] === 'treinado' && !daNova.includes(id)) delete novas[id];
  });
  daNova.forEach((id) => {
    if (!novas[id]) novas[id] = 'treinado';
  });
  return novas;
}

/* ---------- Recursos ---------- */
// Ferimento debilitante no Vigor (SaH p. 105): −1 PV máximo para cada 5% de NEX (ou estágio)
export function calcularMaximos(dados) {
  const m = maximosSemFerimentos(dados);
  const vigor = ferimentosNoAtributo(dados, 'vig');
  if (!vigor) return m;
  const passos = ehSobrevivente(dados) ? estagioDe(dados) : niveisExtras(dados.nex) + 1;
  return { ...m, pv: Math.max(1, m.pv - vigor * passos) };
}

function maximosSemFerimentos(dados) {
  const origem = bonusDaOrigem(dados);
  const metade = (san) => (origem.sanInicialMetade ? Math.floor(san / 2) : san);

  // Sobrevivente: pelo estágio, sem NEX
  if (ehSobrevivente(dados)) {
    const base = baseDoSobrevivente(dados, estagioDe(dados), dadosDaTrilha(dados) ? dados.trilha : '');
    return { pv: base.pv + origem.pv, pe: base.pe + origem.pe, san: metade(base.san) + origem.san };
  }

  const classe = CLASSES[dados.classe] ?? CLASSES.combatente;
  const { vig = 0, pre = 0 } = dados.atributos ?? {};
  const extras = niveisExtras(dados.nex);
  const sanInicial = metade(classe.san.inicial);

  // Ex-sobrevivente (Treinamento Especial): começa do que tinha + o bônus da classe nova
  const ex = dados.exSobrevivente;
  if (ex && TREINAMENTO_ESPECIAL[dados.classe]) {
    const base = baseDoSobrevivente(dados, ex.estagio, ex.trilha);
    const bonus = TREINAMENTO_ESPECIAL[dados.classe];
    const pvTrilha = efeitosDaTrilha(dados).pvPorNex * (extras + 1);
    const poderes = efeitosDosPoderes(dados);
    return {
      pv: base.pv + bonus.pv + extras * (classe.pv.porNex + vig) + origem.pv + pvTrilha + poderes.pv,
      pe: base.pe + bonus.pe + extras * (classe.pe.porNex + pre) + origem.pe + poderes.pe,
      san: metade(base.san) + bonus.san + extras * classe.san.porNex + origem.san,
    };
  }

  // Trilha (ex.: Casca Grossa): +PV para cada 5% de NEX
  const pvTrilha = efeitosDaTrilha(dados).pvPorNex * (extras + 1);
  const poderes = efeitosDosPoderes(dados);
  return {
    pv: classe.pv.inicial + vig + extras * (classe.pv.porNex + vig) + origem.pv + pvTrilha + poderes.pv,
    pe: classe.pe.inicial + pre + extras * (classe.pe.porNex + pre) + origem.pe + poderes.pe,
    san: sanInicial + extras * classe.san.porNex + origem.san,
  };
}

// Valor atual de cada recurso; se nunca foi mexido, começa cheio
export function calcularAtuais(dados) {
  const maximos = calcularMaximos(dados);
  return Object.fromEntries(
    Object.entries(maximos).map(([id, max]) => [id, Math.min(dados.atuais?.[id] ?? max, max)])
  );
}

// Formato comum a todos os sistemas: lista de recursos prontos para desenhar
// "temporario" = pontos temporários (podem passar do máximo e são gastos primeiro)
export function recursos(dados) {
  // NPC simples e monstro: só PV, digitado na ficha
  if (ehNpcSimples(dados) || ehMonstro(dados)) {
    const { pv, pvMax } = vidaSimples(dados);
    return [{ ...RECURSOS[0], atual: pv, maximo: pvMax, temporario: 0 }];
  }
  const maximos = calcularMaximos(dados);
  const atuais = calcularAtuais(dados);
  return RECURSOS.map((r) => ({
    ...r,
    atual: atuais[r.id],
    maximo: maximos[r.id],
    temporario: Math.max(0, dados.temporarios?.[r.id] ?? 0),
  }));
}

/* ---------- Mudanças nos recursos (devolvem só o pedaço de "dados" que mudou) ---------- */

// Perder: gasta primeiro os pontos temporários, depois o valor atual
export function perderRecurso(dados, id, quantidade) {
  const temporario = Math.max(0, dados.temporarios?.[id] ?? 0);
  const doTemporario = Math.min(temporario, quantidade);
  const atuais = calcularAtuais(dados);

  return {
    temporarios: { ...dados.temporarios, [id]: temporario - doTemporario },
    atuais: { ...atuais, [id]: Math.max(0, atuais[id] - (quantidade - doTemporario)) },
  };
}

// Recuperar ou digitar: o valor normal nunca passa do máximo
export function definirAtual(dados, id, valor) {
  const maximo = calcularMaximos(dados)[id];
  const atuais = calcularAtuais(dados);
  return { atuais: { ...atuais, [id]: Math.min(Math.max(valor, 0), maximo) } };
}

export const definirTemporario = (dados, id, valor) => ({
  temporarios: { ...dados.temporarios, [id]: Math.max(0, valor) },
});

// Contagem de morrendo/enlouquecendo ligada a um recurso (ou null se ele não tem)
export function contagemDoRecurso(dados, recursoId) {
  if (recursoId === 'san' && usaRegrasMedo()) return null;   // regras de medo: SAN 0 não conta
  const regra = CONTAGENS[recursoId];
  if (!regra) return null;
  return { ...regra, valor: Math.min(dados.contagens?.[regra.id] ?? 0, regra.limite) };
}

export const definirContagem = (dados, contagemId, valor) => ({
  contagens: { ...dados.contagens, [contagemId]: Math.max(0, valor) },
});

// Limite de PE por turno = NEX/5, e 20 no NEX 99% (é o 20º nível). Universitário soma +1.
// O sobrevivente tem limite 1 em qualquer estágio.
export const limitePePorTurno = (dados) => (ehSobrevivente(dados)
  ? 1
  : niveisExtras(dados.nex ?? 5) + 1 + bonusDaOrigem(dados).limitePe);

export function deslocamento(dados) {
  const metros = dados.deslocamento ?? 9;
  return { metros, quadrados: Math.floor(metros / 1.5) };
}

/* ---------- Perícias ---------- */
export const grauDaPericia = (dados, id) => dados.pericias?.[id] ?? 'destreinado';
export const ehTreinada = (dados, id) => grauDaPericia(dados, id) !== 'destreinado';

export function bonusPericia(dados, id) {
  const treino = GRAUS[grauDaPericia(dados, id)]?.bonus ?? 0;
  const outros = Number(dados.periciasOutros?.[id]) || 0;   // item, condição… (pode ser negativo)
  const trilha = efeitosDaTrilha(dados).pericias[id] ?? 0;   // ex.: Gatuno, Iniciativa Aprimorada
  const poderes = efeitosDosPoderes(dados).pericias[id] ?? 0;  // ex.: Vitalidade Reforçada
  return treino + outros + trilha + poderes;
}

// Atributo 0 rola 2d20 e fica com o menor (↓)
// Cada ferimento debilitante no atributo tira 1d20 (SaH p. 105)
export const atributoEfetivo = (dados, atributoId) => (dados.atributos?.[atributoId] ?? 0) - ferimentosNoAtributo(dados, atributoId);

// Atributo 0 ou negativo (SaH p. 81): 2d20 + 1 por ponto abaixo de 0, ficando com o menor
export const dadosDeUmAtributo = (valor) => (valor >= 1 ? `${valor}d20` : `${2 - valor}d20↓`);

export function dadosDoAtributo(dados, atributoId) {
  return dadosDeUmAtributo(atributoEfetivo(dados, atributoId));
}

// Perícias que pedem kit (Crime, Enganação, Medicina, Tecnologia)
export const precisaDeKit = (id) => Boolean(PERICIAS.find((p) => p.id === id)?.kit);
export const temKit = (dados, id) => Boolean(dados.kits?.[id]);
export const PENALIDADE_SEM_KIT = 5;

// Ex.: "3d20+5" (vai ser usado pelo rolador de dados). Sem kit, desconta a penalidade.
export function dadosDoTeste(dados, periciaId) {
  const pericia = PERICIAS.find((p) => p.id === periciaId);
  const semKit = precisaDeKit(periciaId) && !temKit(dados, periciaId);
  const carga = pericia.carga ? penalidadeDeCarga(dados) : 0;   // proteção pesada: −5
  const bonus = bonusPericia(dados, periciaId) - (semKit ? PENALIDADE_SEM_KIT : 0) - carga;
  const base = dadosDoAtributo(dados, pericia.atributo);
  if (!bonus) return base;
  return bonus > 0 ? `${base}+${bonus}` : `${base}${bonus}`;
}

/* ---------- Proteção e proficiências (livro p. 54 e 62) ---------- */
// Proteção vestida: 'leve', 'pesada' ou '' (nenhuma).
// Fichas antigas tinham só o texto em "protecao": tenta reconhecer "leve"/"pesada" nele.
export function protecaoVestida(dados) {
  if (dados.armadura !== undefined) return PROTECOES[dados.armadura] ? dados.armadura : '';
  const texto = (dados.protecao ?? '').toLowerCase();
  if (texto.includes('pesada')) return 'pesada';
  if (texto.includes('leve')) return 'leve';
  return '';
}

export const usaEscudo = (dados) => Boolean(dados.escudo);

// Proficiências da classe + as marcadas a mais (poderes como "Proteção Pesada")
export function proficiencias(dados) {
  const daClasse = CLASSES[dados.classe]?.proficiencias ?? { armas: [], protecoes: [] };
  const extras = dados.proficienciasExtras ?? [];
  return [...new Set([...daClasse.armas, ...daClasse.protecoes, ...extras])];
}

// Sem proficiência na proteção (escudo conta como pesada): −2d20 em testes de Força e Agilidade
export function semProficienciaNaProtecao(dados) {
  const sabe = proficiencias(dados);
  const vestida = protecaoVestida(dados);
  return Boolean((vestida && !sabe.includes(vestida)) || (usaEscudo(dados) && !sabe.includes('pesada')));
}

// Defesa que vem da proteção + escudo
export const defesaDaProtecao = (dados) =>
  (PROTECOES[protecaoVestida(dados)]?.defesa ?? 0) + (usaEscudo(dados) ? ESCUDO.defesa : 0);

// RD da proteção pesada (balístico, corte, impacto e perfuração)
export const rdDaProtecao = (dados) => PROTECOES[protecaoVestida(dados)]?.rd ?? 0;

// Penalidade nas perícias afetadas por carga (Acrobacia, Crime, Furtividade)
export const penalidadeDeCarga = (dados) => PROTECOES[protecaoVestida(dados)]?.penalidadeCarga ?? 0;

/* ---------- Defesa ---------- */
// 10 + AGI + proteção/escudo + outros (+ "equipamento" de fichas antigas, digitado à mão)
export function calcularDefesa(dados) {
  const { equipamento = 0, outros = 0 } = dados.defesa ?? {};
  return 10 + (dados.atributos?.agi ?? 0) + defesaDaProtecao(dados)
    + Math.max(0, equipamento) + Math.max(0, outros) + bonusDaOrigem(dados).defesa;
}

// Reações de defesa (livro p. 88). REGRA DA MESA: todo personagem pode Esquivar e Bloquear, mesmo
// sem treino — sem treino em Reflexos/Fortitude, conta como treinado só para a reação (a perícia
// na ficha continua como está). Ficha e combate usam a mesma conta.
export const bonusDeReacao = (dados, id) => bonusPericia(dados, id) + (ehTreinada(dados, id) ? 0 : GRAUS.treinado.bonus);

// Esquiva: soma o bônus de Reflexos na Defesa contra um ataque
export const calcularEsquiva = (dados) => calcularDefesa(dados) + bonusDeReacao(dados, 'reflexos');

// Bloqueio: contra ataque corpo a corpo, recebe RD igual ao bônus de Fortitude
export const calcularBloqueio = (dados) => bonusDeReacao(dados, 'fortitude');

export function resumo(dados) {
  if (ehNpcSimples(dados)) return dados.papel || 'NPC';
  if (ehMonstro(dados)) return `VD ${dados.vd ?? '—'} · ${ELEMENTOS[dados.elemento]?.nome ?? 'Mundano'}`;
  const classe = CLASSES[dados.classe];
  if (ehSobrevivente(dados)) return `Sobrevivente · Estágio ${estagioDe(dados)}`;
  return `${classe?.nome ?? 'Sem classe'} · NEX ${dados.nex ?? 5}%`;
}

/* ---------- Para as listas de fichas ---------- */

// Estado do agente, do mais grave para o mais leve (ou null se está tudo bem).
// Livro p. 88: PV 0 = morrendo · SAN 0 = enlouquecendo (3 turnos/rodadas = morto/insano)
//              PV abaixo da metade = machucado · SAN abaixo da metade = perturbado
export function estado(dados) {
  if (ehNpcSimples(dados) || ehMonstro(dados)) {
    const { pv, pvMax } = vidaSimples(dados);
    if (pvMax > 0 && pv === 0) return { id: 'morrendo', rotulo: ehMonstro(dados) ? 'Derrotado' : 'Morrendo' };
    if (pv < pvMax / 2) return { id: 'machucado', rotulo: 'Machucado' };
    return null;
  }
  const lista = recursos(dados);
  const pv = lista.find((r) => r.id === 'pv');
  const san = lista.find((r) => r.id === 'san');
  const abaixoDaMetade = (r) => r.atual < r.maximo / 2;
  const chegouNoFim = (id) => {
    const c = contagemDoRecurso(dados, id);
    return c && c.valor >= c.limite;
  };

  if (chegouNoFim('pv')) return { id: 'morto', rotulo: 'Morto' };
  if (chegouNoFim('san')) return { id: 'insano', rotulo: 'Insano' };
  if (pv.atual === 0) return { id: 'morrendo', rotulo: 'Morrendo' };
  if (san.atual === 0) return usaRegrasMedo() ? { id: 'comMedo', rotulo: 'Com medo' } : { id: 'enlouquecendo', rotulo: 'Enlouquecendo' };
  if (abaixoDaMetade(pv)) return { id: 'machucado', rotulo: 'Machucado' };
  if (abaixoDaMetade(san)) return { id: 'perturbado', rotulo: 'Perturbado' };
  return null;
}

// Atributos para o cartão grande do próprio agente (NPC simples e monstro não entram)
export const atributos = (dados) => (ehNpcSimples(dados) || ehMonstro(dados)
  ? []
  : ATRIBUTOS.map((a) => ({ sigla: a.sigla, nome: a.nome, valor: dados.atributos?.[a.id] ?? 0 })));

// Três informações de destaque para o card
export function destaques(dados) {
  if (ehMonstro(dados)) {
    return [
      { rotulo: 'Defesa', valor: dados.defesa ?? '—' },
      { rotulo: 'VD', valor: dados.vd ?? '—' },
      { rotulo: 'Tamanho', valor: TAMANHOS.find((t) => t.id === dados.tamanho)?.nome ?? '—' },
    ];
  }
  if (ehNpcSimples(dados)) {
    return [
      { rotulo: 'Defesa', valor: dados.npc?.defesa ?? 10 },
      { rotulo: 'Onde', valor: dados.local || '—' },
    ];
  }
  return [
    { rotulo: 'Defesa', valor: calcularDefesa(dados) },
    { rotulo: 'Origem', valor: nomeDaOrigem(dados) || '—' },
    ehSobrevivente(dados)
      ? { rotulo: 'Estágio', valor: estagioDe(dados) }
      : { rotulo: 'NEX', valor: `${dados.nex ?? 5}%` },
  ];
}


/* ---------- Rituais ---------- */
// Cada ritual conhecido fica salvo como { id, elemento, deClasse }.
// deClasse: aprendido pela classe (ex.: Ocultista) — não conta no limite.
// forma: 'basico' | 'discente' | 'verdadeiro'
 
// DT para resistir aos seus rituais (livro p. 121): 10 + limite de PE + Presença
export const dtDeRituais = (dados) => 10 + limitePePorTurno(dados) + (dados.atributos?.pre ?? 0);
 
// Custo total: o do círculo + o extra da forma escolhida
export const custoDoRitual = (ritual, forma = 'basico') =>
  (CUSTO_POR_CIRCULO[ritual.circulo] ?? 0) + (forma === 'basico' ? 0 : ritual[forma]?.pe ?? 0);
 
// Pelo poder Aprender Ritual, o limite é o Intelecto (livro p. 119)
export const limiteDeRituais = (dados) => dados.atributos?.int ?? 0;
export const contarAprendidos = (dados) => (dados.rituais ?? []).filter((r) => !r.deClasse).length;
export const conheceRitual = (dados, id) => (dados.rituais ?? []).some((r) => r.id === id);
 
// "rituaisConhecidos" fica em rituais.js, junto da lista: assim a lista (grande) só é
// baixada com a ficha, e não em toda página da campanha.

// Mudanças (devolvem só o pedaço de "dados" que mudou, igual às de recursos)
export function aprenderRitual(dados, ritual) {
  if (conheceRitual(dados, ritual.id)) return {};
  const novo = { id: ritual.id, elemento: ritual.elementos[0], deClasse: false };
  return { rituais: [...(dados.rituais ?? []), novo] };
}
 
export const esquecerRitual = (dados, id) => ({
  rituais: (dados.rituais ?? []).filter((r) => r.id !== id),
});
 
export const alterarRitual = (dados, id, mudancas) => ({
  rituais: (dados.rituais ?? []).map((r) => (r.id === id ? { ...r, ...mudancas } : r)),
});
 
// A forma cabe no limite de PE por turno? (livro p. 121: nunca se gasta mais que o limite)
export const formaPermitida = (dados, ritual, forma) => custoDoRitual(ritual, forma) <= limitePePorTurno(dados);
 
// Só conjura se couber no limite por turno e no PE que sobrou (com temporários)
export function podeConjurar(dados, ritual, forma = 'basico') {
  const pe = recursos(dados).find((r) => r.id === 'pe');
  return formaPermitida(dados, ritual, forma) && custoDoRitual(ritual, forma) <= pe.atual + pe.temporario;
}
 
export const conjurarRitual = (dados, ritual, forma = 'basico') =>
  perderRecurso(dados, 'pe', custoDoRitual(ritual, forma));
 
// O custo do paranormal (livro p. 121): aviso mostrado antes de conjurar
const PERDA_PERMANENTE_MEDO = { basico: 1, discente: 2, verdadeiro: 3 };
 
export function custoParanormal(ritual, elemento, forma = 'basico') {
  const custo = custoDoRitual(ritual, forma);
  if (elemento === 'med') return `Medo: perde ${custo} SAN e ${PERDA_PERMANENTE_MEDO[forma]} SAN permanente`;
  return `Ocultismo DT ${20 + custo} · se falhar, perde ${custo} SAN`;
}
 