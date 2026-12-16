/*
 * Combate furtivo: o campo é um mapa de zonas ligadas (salas, corredores, pátios).
 *
 * combate.dados.tipo = 'furtivo' | 'normal' (sem o campo = normal)
 * combate.dados.zonas = [{ id, nome, luz: 'escuro'|'penumbra'|'claro', esconderijos: 0..3, liga: [idsDasZonas] }]
 *   Só o mestre grava. O jogador recebe só as zonas que o grupo já visitou e, das vizinhas, a saída.
 * combate.dados.conhecidas = [idsDasZonas] ← o que o grupo já viu (cresce quando um agente entra numa zona)
 * participante.zona = id da zona onde ele está
 */

export const LUZES = [
  { id: 'escuro', rotulo: 'Escuro', dica: 'Fácil de se esconder' },
  { id: 'penumbra', rotulo: 'Penumbra', dica: 'Luz normal' },
  { id: 'claro', rotulo: 'Iluminado', dica: 'Difícil de se esconder' },
];
export const MAX_ESCONDERIJOS = 3;

export const ehFurtivo = (dados) => dados?.tipo === 'furtivo';
export const zonasDe = (dados) => (Array.isArray(dados?.zonas) ? dados.zonas : []);
export const luzDe = (zona) => LUZES.find((l) => l.id === zona?.luz) ?? LUZES[1];

const novoIdDeZona = () => `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** O mapa de um combate furtivo recém-criado: uma zona de entrada, para o mestre ir montando o resto */
export const mapaInicial = () => [{ id: novoIdDeZona(), nome: 'Entrada', luz: 'penumbra', esconderijos: 1, liga: [] }];

/** Zonas ligadas a esta (a ligação vale nos dois sentidos, mesmo que só uma ponta a tenha gravada) */
export const vizinhasDe = (zonas, id) => zonas
  .filter((z) => z.id !== id && (z.liga?.includes(id) || zonas.find((o) => o.id === id)?.liga?.includes(z.id)))
  .map((z) => z.id);

export function adicionarZona(dados) {
  const zonas = zonasDe(dados);
  const zona = { id: novoIdDeZona(), nome: `Zona ${zonas.length + 1}`, luz: 'penumbra', esconderijos: 0, liga: [] };
  return { dados: { ...dados, zonas: [...zonas, zona] }, zona };
}

/** Muda nome, luz ou esconderijos de uma zona */
export function editarZona(dados, id, mudanca) {
  const limpa = { ...mudanca };
  if ('esconderijos' in limpa) limpa.esconderijos = Math.min(MAX_ESCONDERIJOS, Math.max(0, Math.round(Number(limpa.esconderijos) || 0)));
  if ('nome' in limpa) limpa.nome = String(limpa.nome).slice(0, 40);
  if ('luz' in limpa && !LUZES.some((l) => l.id === limpa.luz)) delete limpa.luz;
  return { ...dados, zonas: zonasDe(dados).map((z) => (z.id === id ? { ...z, ...limpa } : z)) };
}

/** Liga duas zonas (ou desliga, se já estavam ligadas) */
export function alternarLigacao(dados, a, b) {
  if (a === b) return dados;
  const zonas = zonasDe(dados);
  const ligadas = vizinhasDe(zonas, a).includes(b);
  return {
    ...dados,
    zonas: zonas.map((z) => {
      if (z.id !== a && z.id !== b) return z;
      const outro = z.id === a ? b : a;
      const liga = (z.liga ?? []).filter((x) => x !== outro);
      return { ...z, liga: ligadas ? liga : [...liga, outro] };
    }),
  };
}

/** Apaga uma zona: some das ligações e quem estava nela fica sem posição */
export function apagarZona(dados, id) {
  return {
    ...dados,
    zonas: zonasDe(dados).filter((z) => z.id !== id).map((z) => ({ ...z, liga: (z.liga ?? []).filter((x) => x !== id) })),
    conhecidas: (dados.conhecidas ?? []).filter((x) => x !== id),
    participantes: (dados.participantes ?? []).map((p) => {
      if (p.zona !== id) return p;
      const { zona: _zona, ...resto } = p;
      return resto;
    }),
  };
}

/** Põe um participante numa zona. Quando é um agente, a zona passa a ser conhecida do grupo */
export function moverPara(dados, participanteId, zonaId) {
  const p = (dados.participantes ?? []).find((x) => x.id === participanteId);
  if (!p) return dados;
  const conhecidas = p.lado === 'agentes' && zonaId ? [...new Set([...(dados.conhecidas ?? []), zonaId])] : dados.conhecidas;
  return {
    ...dados,
    ...(conhecidas && { conhecidas }),
    participantes: dados.participantes.map((x) => {
      if (x.id !== participanteId) return x;
      if (!zonaId) {
        const { zona: _zona, ...resto } = x;
        return resto;
      }
      return { ...x, zona: zonaId };
    }),
  };
}

/** Dá para andar de uma zona à outra? (precisam estar ligadas) */
export const podeAndar = (dados, de, para) => Boolean(de && para && de !== para && vizinhasDe(zonasDe(dados), de).includes(para));

/**
 * Onde desenhar cada zona: em camadas pela distância da primeira zona (a entrada).
 * Devolve { pos: { [id]: { x, y } } (0 a 1), camadas, maior (zonas na camada mais cheia) }.
 * Com "vertical" as camadas descem em vez de ir para a direita.
 */
export function posicionar(zonas, vertical = false) {
  const camadas = [];
  const vistas = new Set();
  zonas.forEach((raiz) => {
    if (vistas.has(raiz.id)) return;
    let fila = [raiz.id];
    vistas.add(raiz.id);
    let nivel = 0;
    while (fila.length) {
      camadas[nivel] = [...(camadas[nivel] ?? []), ...fila];
      const proxima = [];
      fila.forEach((id) => vizinhasDe(zonas, id).forEach((v) => {
        if (!vistas.has(v)) { vistas.add(v); proxima.push(v); }
      }));
      fila = proxima;
      nivel += 1;
    }
  });
  const pos = {};
  camadas.forEach((ids, i) => ids.forEach((id, j) => {
    const aoLongo = (i + 0.5) / camadas.length;
    const atravessado = (j + 0.5) / ids.length;
    pos[id] = vertical ? { x: atravessado, y: aoLongo } : { x: aoLongo, y: atravessado };
  }));
  return { pos, camadas: camadas.length, maior: Math.max(1, ...camadas.map((c) => c.length)) };
}

/*
 * ---------- Etapa 2: esconder-se, ronda e detecção ----------
 * participante.escondido = total de Furtividade de quem se escondeu (vale até agir ou andar);
 * participante.rota = [ids de zona] da ronda do guarda, .passo = onde ela está; .cacando = a rodada em que
 * ele viu um agente (se não for derrubado até a rodada seguinte, ele grita e o combate vira normal).
 */
const BONUS_DA_LUZ = { escuro: 5, penumbra: 0, claro: -5 };

/** Bônus de Furtividade de quem se esconde nesta zona: escuro +5, iluminado −5, e +5 com esconderijo */
export function bonusDeEsconder(zona) {
  if (!zona) return 0;
  return (BONUS_DA_LUZ[zona.luz] ?? 0) + (zona.esconderijos > 0 ? 5 : 0);
}

const mudar = (dados, id, parte) => ({
  ...dados,
  participantes: dados.participantes.map((p) => (p.id === id ? { ...p, ...parte } : p)),
});

export function esconder(dados, id, total) {
  return mudar(dados, id, { escondido: total });
}

export function revelar(dados, id) {
  const { participantes } = dados;
  if (!participantes.some((p) => p.id === id && p.escondido != null)) return dados;
  return { ...dados, participantes: participantes.map((p) => {
    if (p.id !== id) return p;
    const { escondido: _e, ...resto } = p;
    return resto;
  }) };
}

export function mudarRota(dados, guardaId, rota) {
  return mudar(dados, guardaId, { rota, passo: 0 });
}

/** Para onde o guarda vai no próximo passo da ronda (volta ao começo no fim). null se não tem ronda */
export function proximoDaRota(guarda) {
  const rota = guarda?.rota ?? [];
  if (!rota.length) return null;
  const passo = ((guarda.passo ?? -1) + 1) % rota.length;
  return { zona: rota[passo], passo };
}

/**
 * Quem o guarda percebe agora, vendo a zona onde está (ou vai estar). `testePercepcao` é o total que ele rolou.
 * Quem está à vista é visto; quem está escondido só é visto se a Percepção empatar ou passar. [{ id, motivo }]
 */
export function quemOGuardaVe(dados, zonaId, testePercepcao, ehCaido = () => false) {
  return dados.participantes
    .filter((p) => p.lado === 'agentes' && p.zona === zonaId && !p.oculto && !ehCaido(p))
    .filter((p) => p.escondido == null || testePercepcao >= p.escondido)
    .map((p) => ({ id: p.id, escondido: p.escondido }));
}

/** O guarda viu alguém (ou passa a caçar): guarda a rodada e tira os vistos do esconderijo */
export function guardaViu(dados, guardaId, vistos) {
  let novo = dados;
  vistos.forEach((v) => { novo = revelar(novo, v.id); });
  return mudar(novo, guardaId, { cacando: novo.participantes.find((p) => p.id === guardaId)?.cacando ?? dados.rodada });
}

/** Guardas que caçam desde uma rodada anterior e continuam de pé: gritam */
export function guardasQueGritam(dados, ehCaido = () => false) {
  return dados.participantes.filter((p) => p.lado === 'ameacas' && p.cacando != null && p.cacando < dados.rodada && !ehCaido(p));
}

/*
 * ---------- Etapa 3: ruído e Distrair ----------
 * Ruído: 0 silêncio, 1 baixo (só a zona), 2 ou 3 (a zona e as vizinhas). Guarda que ouve e não está caçando
 * fica desconfiado (participante.desconfiado = zona do barulho) e vai investigar.
 */
export const RUIDOS = [
  { valor: 1, rotulo: 'Baixo', dica: 'só a zona' },
  { valor: 2, rotulo: 'Médio', dica: 'a zona e as vizinhas' },
  { valor: 3, rotulo: 'Alto', dica: 'tiro: a zona e as vizinhas' },
];

/** Ruído de uma carta de ataque: arma de fogo 3, o resto 2 */
export const ruidoDoAtaque = (armaId) => (/pistola|rev[oó]lver|fuzil|espingarda|metralhadora|sniper/i.test(armaId ?? '') ? 3 : 2);

/** Zonas que ouvem um ruído feito em `zonaId` */
export function zonasQueOuvem(zonas, zonaId, valor) {
  if (!zonaId || valor < 1) return [];
  return valor >= 2 ? [zonaId, ...vizinhasDe(zonas, zonaId)] : [zonaId];
}

/** Faz barulho: guardas (de pé, não caçando) nas zonas que ouvem ficam desconfiados. Devolve { dados, ouviram } */
export function fazerBarulho(dados, zonaId, valor, ehCaido = () => false) {
  const ouvem = new Set(zonasQueOuvem(dados.zonas ?? [], zonaId, valor));
  const ouviram = dados.participantes.filter((p) => p.lado === 'ameacas' && p.cacando == null && ouvem.has(p.zona) && !ehCaido(p));
  const ids = new Set(ouviram.map((p) => p.id));
  return {
    ouviram,
    dados: { ...dados, participantes: dados.participantes.map((p) => (ids.has(p.id) ? { ...p, desconfiado: zonaId } : p)) },
  };
}

/** O guarda chegou ou desistiu: some a desconfiança */
export function acalmar(dados, id) {
  return { ...dados, participantes: dados.participantes.map((p) => {
    if (p.id !== id || p.desconfiado == null) return p;
    const { desconfiado: _d, ...resto } = p;
    return resto;
  }) };
}

/** Próximo passo no caminho mais curto de `de` até `para` (null se já está lá ou não há caminho) */
export function passoAte(zonas, de, para) {
  if (!de || !para || de === para) return null;
  const veio = { [de]: null };
  let fila = [de];
  while (fila.length) {
    const proxima = [];
    for (const id of fila) {
      for (const v of vizinhasDe(zonas, id)) {
        if (v in veio) continue;
        veio[v] = id;
        if (v === para) {
          let passo = v;
          while (veio[passo] !== de) passo = veio[passo];
          return passo;
        }
        proxima.push(v);
      }
    }
    fila = proxima;
  }
  return null;
}
