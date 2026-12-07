/*
 * Sobrevivendo ao Horror (p. 87–89, 105): medo e ferimentos debilitantes.
 * Resumos com palavras nossas (não é o texto do livro).
 */
import { dado } from './cenasSah';

/* ---------- Visões de medo (p. 87): o mestre rola no painel Cenas ---------- */
export const VISOES = [
  { id: 'inquietante', nome: 'Visão inquietante', exemplo: 'Algo que dá medo, como um cadáver num quarto.', dados: [1, 4], dt: 15, resistencia: 'anula' },
  { id: 'perturbadora', nome: 'Visão perturbadora', exemplo: 'Algo enervante, mas ainda real: um ritual preparado, fotos de um crime violento.', dados: [1, 6], dt: 20, resistencia: 'metade' },
  { id: 'assustadora', nome: 'Visão assustadora', exemplo: 'Algo entre o real e o paranormal: uma garra grande demais, um boneco de faca na mão.', dados: [2, 6], dt: 25, resistencia: 'metade' },
  { id: 'sinistra', nome: 'Visão sinistra', exemplo: 'O paranormal claro: sangue brotando da parede, um cadáver que se mexe.', dados: [4, 4], dt: 30, resistencia: 'metade' },
  { id: 'macabra', nome: 'Visão macabra', exemplo: 'Paranormal indiscutível, capaz de abalar um veterano.', dados: [4, 8], dt: 35, resistencia: 'metade' },
  { id: 'aterrorizante', nome: 'Visão aterrorizante', exemplo: 'Os piores pesadelos: criaturas impossíveis torturando uma cidade.', dados: [4, 12], dt: 40, resistencia: 'metade' },
];
export const AMBIENTE_HORRIPILANTE = 'Lugar de dar medo (mansão escura, laboratório de experimentos): 1 de dano mental por rodada (o mestre pode subir para 2 ou 5). Sem rodadas, a cada ação ou a cada 5–10 minutos.';

export function rolarVisao(visao) {
  const [qtd, lados] = visao.dados;
  const valores = Array.from({ length: qtd }, () => dado(lados));
  const total = valores.reduce((s, v) => s + v, 0);
  return { valores, total, metade: Math.floor(total / 2) };
}

/* ---------- Efeitos de medo (p. 88–89) ---------- */
// Com SAN 0, cada dano mental (ou chegar a 0) rola 2d10 + 1 por efeito que já tem.
// Saiu um que já tem: fica com o seguinte. Duram até recuperar 1 SAN.
export const EFEITOS_MEDO = {
  2: { nome: 'Encorajamento', texto: 'O medo traz o melhor: recupera 1 SAN para cada 5% de NEX e ganha +1d20 num teste à escolha até o fim da cena.' },
  3: { nome: 'Surto de adrenalina', texto: '+5 em ataques e dano até o fim da cena. Para fazer qualquer coisa que não seja atacar, Vontade DT 20; falhou, perde a ação.' },
  4: { nome: 'Hesitação', texto: 'Gagueja e vacila: atordoado por 1 rodada.' },
  5: { nome: 'Fraqueza', texto: 'Passa mal, sua frio, talvez vomite: fica fraco.' },
  6: { nome: 'Lapso', texto: 'O que aconteceu há mais de uma hora fica nebuloso: fica frustrado.' },
  7: { nome: 'Ansiedade', texto: 'Nervoso demais: falha sozinho no próximo teste (ou gasta uma ação padrão do próximo turno com algo inútil para se livrar disso).' },
  8: { nome: 'Desorientação', texto: 'Não entende onde está nem o que acontece: fica desprevenido.' },
  9: { nome: 'Desespero', texto: 'Tristeza esmagadora, culpa, inutilidade: falha sozinho em todo teste de Vontade.' },
  10: { nome: 'Histeria', texto: 'Ri ou chora sem controle por 1d4 rodadas, com −1d20 em todos os testes.' },
  11: { nome: 'Abalo', texto: 'Tremendo e ofegante: fica abalado.' },
  12: { nome: 'Alucinação', texto: 'Vê sombras e ouve vozes que não existem. Em todo teste, se o maior d20 sair ímpar, falha.' },
  13: { nome: 'Susto', texto: 'Treme e arfa sem controle: fica apavorado.' },
  14: { nome: 'Confusão', texto: 'Perde o controle das próprias ações: fica confuso.' },
  15: { nome: 'Paralisia', texto: 'Congela: paralisado por 1d4 rodadas e depois abalado.' },
  16: { nome: 'Pavor', texto: 'Pânico: usa todas as ações para fugir do que causa o medo. Ações de concentração (como conjurar) têm 50% de chance de falhar. Sem como fugir, fica encolhido sem agir.' },
  17: { nome: 'Desmaio', texto: 'A mente se desliga: fica inconsciente.' },
  18: { nome: 'Trauma', texto: 'Paralisado como na Paralisia e rola 1d6: de 1 a 5 perde 1 ponto para sempre (Agilidade, Força, Intelecto, Presença, Vigor); no 6 não perde nada.' },
  19: { nome: 'Loucura', texto: 'A mente sucumbe: fica enlouquecendo (livro básico, p. 88).' },
  20: { nome: 'Choque sistêmico', texto: 'O corpo entra em choque (parada cardíaca ou pior): fica morrendo.' },
};
const ATRIBUTOS_TRAUMA = ['Agilidade', 'Força', 'Intelecto', 'Presença', 'Vigor'];

// A campanha aberta usa as regras de medo? (anotado pela tela da campanha ao abrir/mudar)
// Com elas, SAN 0 não é "enlouquecendo": não tem contagem nem tira o agente da luta.
let regrasMedo = false;
export const anotarRegrasMedo = (ligadas) => { regrasMedo = Boolean(ligadas); };
export const usaRegrasMedo = () => regrasMedo;

export const efeitosDeMedo = (dados) => (Array.isArray(dados.efeitosMedo) ? dados.efeitosMedo : []);

/** Rola um efeito de medo. extra: +5 ao se entregar para o medo. Devolve { efeito, conta } */
export function rolarEfeitoDeMedo(dados, extra = 0) {
  const atuais = efeitosDeMedo(dados);
  const a = dado(10);
  const b = dado(10);
  const soma = a + b + atuais.length + extra;
  let n = Math.min(20, soma);
  while (n < 20 && atuais.some((e) => e.n === n)) n += 1;
  const efeito = { uid: `${Date.now().toString(36)}${dado(999)}`, n };
  if (n === 18) {
    const d6 = dado(6);
    efeito.trauma = d6 <= 5 ? `1d6 = ${d6}: perde 1 de ${ATRIBUTOS_TRAUMA[d6 - 1]}` : '1d6 = 6: não perde nenhum atributo';
  }
  const partes = [a, b, ...(atuais.length ? [atuais.length] : []), ...(extra ? [extra] : [])];
  efeito.conta = `${partes.join(' + ')} = ${soma}${n !== Math.min(20, soma) ? ` → ${n} (já tinha)` : ''}`;
  return efeito;
}

/* ---------- Ferimentos debilitantes (p. 105) ---------- */
// Falhou no Fortitude contra dano massivo: em vez de cair a 0 PV, rola 1d6 (6 = só superficial)
export const ATRIBUTO_DO_FERIMENTO = ['agi', 'for', 'int', 'pre', 'vig'];
export const ferimentosDe = (dados) => (Array.isArray(dados.ferimentos) ? dados.ferimentos : []);
export const ferimentosNoAtributo = (dados, atributoId) => ferimentosDe(dados).filter((f) => f.atributo === atributoId).length;
