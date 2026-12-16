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
export const CASAS_POR_MOVIMENTO = 6;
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
