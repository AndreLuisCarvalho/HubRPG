/*
 * Furtividade na arena: o combate segue normal, mas o mestre liga o modo e aparece o Medidor de Ruído (0 a 3).
 * dados.furtivo = { ruido }. Quem faz barulho sobe o medidor; ele não desce sozinho (o mestre ajusta).
 * Quem se esconde guarda o total de Furtividade em participante.escondido.
 */

export const DT_CORRER = 12;
export const DT_ISCA = 11;

export const NIVEIS_DE_RUIDO = [
  { nome: 'Silêncio', texto: 'As criaturas patrulham rotas fixas, sem saber onde o grupo está.' },
  { nome: 'Rangedor de madeira', texto: 'As criaturas ficam em alerta (+2 em Percepção) e investigam o cômodo do som.' },
  { nome: 'Passos e estalos', texto: 'Os inimigos mais próximos são atraídos agora.' },
  { nome: 'Alarme geral', texto: 'Combate aberto com todas as ameaças ativas.' },
];

export const ehFurtivo = (dados) => Boolean(dados?.furtivo);
export const ruidoDe = (dados) => Math.min(3, Math.max(0, Number(dados?.furtivo?.ruido) || 0));

/** Muda o medidor (delta pode ser negativo); fora do modo furtivo não faz nada */
export function mudarRuido(dados, delta) {
  if (!ehFurtivo(dados)) return dados;
  return { ...dados, furtivo: { ...dados.furtivo, ruido: Math.min(3, Math.max(0, ruidoDe(dados) + delta)) } };
}

/** Liga ou desliga o modo furtivo */
export function ligarFurtivo(dados, ligar) {
  if (ligar) return dados.furtivo ? dados : { ...dados, furtivo: { ruido: 0 } };
  const { furtivo: _furtivo, ...resto } = dados;
  const participantes = (resto.participantes ?? []).map(({ escondido: _escondido, ...p }) => p);
  return { ...resto, participantes };
}

const ARMA_DE_FOGO = /pistola|rev[oó]lver|fuzil|espingarda|metralhadora|sniper|submetralhadora/i;

/**
 * Quanto um ataque sobe o medidor: tiro faz alarme (3), com silenciador só 1; golpe corpo a corpo faz 1;
 * o ataque de quem estava escondido (ataque furtivo) não faz barulho.
 */
export function ruidoDoAtaque(armaId, { silenciada = false, escondido = false } = {}) {
  if (ARMA_DE_FOGO.test(armaId ?? '')) return silenciada ? 1 : 3;
  return escondido ? 0 : 1;
}

/** Acha um silenciador no inventário da ficha (pelo nome) */
export const temSilenciador = (inventario) => (Array.isArray(inventario) ? inventario : []).some((i) => /silenciador/i.test(i?.nome ?? ''));

/** Quem está escondido agora (para o mestre decidir se um guarda percebe) */
export const escondidosDe = (participantes) => participantes.filter((p) => p.lado === 'agentes' && p.escondido != null);

/* ---------- Planta em grade ---------- */
// dados.furtivo.mapa = { l, a, paredes: ['x,y'], portas: ['x,y'], esconderijos: ['x,y'] }; participante.pos = { x, y }
export const chave = (x, y) => `${x},${y}`;

export const mapaNovo = (l = 16, a = 10) => ({ l, a, paredes: [], portas: [], esconderijos: [] });

/** Cria a planta e põe cada um num canto: agentes à esquerda, ameaças à direita */
export function criarPlanta(dados) {
  const mapa = dados.furtivo?.mapa ?? mapaNovo();
  let ag = 0;
  let am = 0;
  const participantes = (dados.participantes ?? []).map((p) => {
    if (p.pos) return p;
    if (p.lado === 'agentes') return { ...p, pos: { x: 1, y: 1 + ag++ * 2 } };
    return { ...p, pos: { x: mapa.l - 2, y: 1 + am++ * 2 }, olhar: 4 };
  });
  return { ...dados, furtivo: { ...dados.furtivo, mapa }, participantes };
}

const MAPA_VAZIO = { paredes: [], portas: [], esconderijos: [] };
export const ehParede = (mapa, x, y) => (mapa ?? MAPA_VAZIO).paredes.includes(chave(x, y));

/** Casas que dá para alcançar andando (8 direções; paredes bloqueiam e não se corta quina). Mapa: chave -> passos */
export function alcancavel(mapa, de, max, ocupadas = []) {
  const bloqueia = (x, y) => x < 0 || y < 0 || x >= mapa.l || y >= mapa.a || ehParede(mapa, x, y);
  const ocupa = new Set(ocupadas.map((o) => chave(o.x, o.y)));
  const dist = new Map([[chave(de.x, de.y), 0]]);
  const fila = [de];
  while (fila.length) {
    const { x, y } = fila.shift();
    const d = dist.get(chave(x, y));
    if (d >= max) continue;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = x + dx;
        const ny = y + dy;
        if ((!dx && !dy) || bloqueia(nx, ny) || dist.has(chave(nx, ny))) continue;
        if (dx && dy && (bloqueia(x + dx, y) || bloqueia(x, y + dy))) continue;
        dist.set(chave(nx, ny), d + 1);
        if (!ocupa.has(chave(nx, ny))) fila.push({ x: nx, y: ny });
      }
    }
  }
  for (const o of ocupa) dist.delete(o);
  return dist;
}

/* ---------- Visão dos guardas ---------- */
// participante.olhar: 0 leste, 1 sudeste, 2 sul, 3 sudoeste, 4 oeste, 5 noroeste, 6 norte, 7 nordeste (o y cresce para baixo)
export const DIRECOES = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
export const ALCANCE_DA_VISAO = 6;

/** Sem parede entre as duas casas (as portas deixam ver) */
function linhaLivre(mapa, a, b) {
  const passos = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i < passos; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / passos);
    const y = Math.round(a.y + ((b.y - a.y) * i) / passos);
    if (ehParede(mapa, x, y)) return false;
  }
  return true;
}

/** As casas que um guarda enxerga: cone de 90° para onde olha, até o alcance, sem atravessar parede */
export function campoDeVisao(mapa, pos, olhar, alcance = ALCANCE_DA_VISAO) {
  const vistas = new Set();
  if (!pos || olhar == null || !DIRECOES[olhar]) return vistas;
  const centro = Math.atan2(DIRECOES[olhar][1], DIRECOES[olhar][0]);
  for (let dx = -alcance; dx <= alcance; dx++) {
    for (let dy = -alcance; dy <= alcance; dy++) {
      const x = pos.x + dx;
      const y = pos.y + dy;
      if ((!dx && !dy) || x < 0 || y < 0 || x >= mapa.l || y >= mapa.a) continue;
      if (Math.hypot(dx, dy) > alcance + 0.01 || ehParede(mapa, x, y)) continue;
      let dif = Math.abs(Math.atan2(dy, dx) - centro);
      if (dif > Math.PI) dif = 2 * Math.PI - dif;
      if (dif <= Math.PI / 4 + 1e-6 && linhaLivre(mapa, pos, { x, y })) vistas.add(chave(x, y));
    }
  }
  return vistas;
}

/** Agentes (com pos) que estão no campo de visão do guarda */
export const agentesNoCampo = (mapa, guarda, agentes) => {
  const campo = campoDeVisao(mapa, guarda.pos, guarda.olhar);
  return agentes.filter((a) => a.pos && campo.has(chave(a.pos.x, a.pos.y)));
};

export const emEsconderijo = (mapa, p) => Boolean(p.pos && mapa.esconderijos.includes(chave(p.pos.x, p.pos.y)));

/**
 * Ataque furtivo: um agente escondido, ou fora do campo de visão do guarda, acerta quem não o percebeu (+2d6 de dano).
 * O mestre tira o "escondido" quando o guarda o descobre.
 */
export function ataqueFurtivo(mapa, atacante, alvo) {
  if (atacante?.lado !== 'agentes' || alvo?.lado !== 'ameacas') return false;
  if (atacante.escondido != null) return true;
  if (!mapa || !atacante.pos || !alvo.pos || alvo.olhar == null) return false;
  return !campoDeVisao(mapa, alvo.pos, alvo.olhar).has(chave(atacante.pos.x, atacante.pos.y));
}

/* ---------- Corpos ---------- */
export const ALERTA_POR_QUEDA = 2;
export const ALERTA_MAXIMO = 6;
export const DT_CORPO = 10;
export const alertaDe = (dados) => Math.min(ALERTA_MAXIMO, Math.max(0, Number(dados?.furtivo?.alerta) || 0));
const distancia = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Guardas que acabaram de cair: +1 ruído cada, e +2 de Percepção para os outros guardas (até +6), até o mestre limpar */
export function registrarQuedas(dados, ids) {
  if (!ehFurtivo(dados) || !ids.length) return dados;
  const novo = mudarRuido(dados, ids.length);
  return {
    ...novo,
    furtivo: {
      ...novo.furtivo,
      caidos: [...new Set([...(dados.furtivo.caidos ?? []), ...ids])],
      alerta: Math.min(ALERTA_MAXIMO, alertaDe(dados) + ALERTA_POR_QUEDA * ids.length),
    },
  };
}

/** Os corpos (guardas caídos) encostados no agente e que ainda estão à vista (fora de esconderijo) */
export const corposAoLado = (mapa, agente, corpos) => (
  agente?.pos ? corpos.filter((c) => c.pos && distancia(agente.pos, c.pos) <= 1 && !emEsconderijo(mapa, c)) : []
);

/** Esconderijos livres onde dá para arrastar o corpo (até 2 casas dele) */
export function esconderijosParaCorpo(mapa, corpo, ocupadas) {
  const alvos = new Map();
  for (const k of mapa.esconderijos) {
    const [x, y] = k.split(',').map(Number);
    if (distancia(corpo.pos, { x, y }) <= 2 && !ocupadas.some((o) => o.x === x && o.y === y)) alvos.set(k, 1);
  }
  return alvos;
}
