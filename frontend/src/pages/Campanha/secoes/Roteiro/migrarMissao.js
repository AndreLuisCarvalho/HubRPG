import { PERICIAS } from '../../../../sistemas/ordemParanormal/modelo';

/**
 * Monta o texto livre de uma missão feita nas Etapas (gancho, cenas, pistas, NPCs, confrontos, clímax).
 * Mapas e fichas viram menções `[[tipo:id]]`. As Etapas continuam guardadas; só o texto é novo.
 */
const ficha = (id) => `[[ficha:${id}]]`;
const quando = (rotulo, valor) => (valor?.trim() ? `${rotulo}: ${valor.trim()}` : '');
const nomePericia = (id) => PERICIAS.find((p) => p.id === id)?.nome ?? id;

export function temEtapasPreenchidas(d) {
  return Boolean(
    d.gancho.texto.trim() || d.gancho.objetivo.trim() || d.cenas.length || d.pistas.length || d.revelacoes.length
    || d.npcs.length || d.confrontos.length || d.climax.texto.trim(),
  );
}

export function textoDasEtapas(d) {
  const blocos = [];
  const secao = (titulo, linhas) => {
    const uteis = linhas.filter(Boolean);
    if (uteis.length) blocos.push([titulo, ...uteis].join('\n'));
  };

  secao('Gancho', [d.gancho.texto.trim(), quando('Objetivo', d.gancho.objetivo), quando('Notas do mestre', d.gancho.notas)]);

  secao('Cenas', d.cenas.map((c, n) => [
    `${c.nome.trim() || `Cena ${n + 1}`}${c.mapaId ? ` ${`[[mapa:${c.mapaId}]]`}` : ''}${c.fichas.length ? ` com ${c.fichas.map(ficha).join(', ')}` : ''}`,
    c.descricao.trim(),
  ].filter(Boolean).join('\n')));

  const nomeDaCena = (id) => d.cenas.find((c) => c.id === id)?.nome.trim();
  const pistaTexto = (p) => {
    const detalhes = [p.pericia ? `${nomePericia(p.pericia)}${p.dt ? ` DT ${p.dt}` : ''}` : '', nomeDaCena(p.cenaId) ? `na cena ${nomeDaCena(p.cenaId)}` : ''].filter(Boolean);
    return `- ${p.texto.trim() || 'Pista sem texto'}${detalhes.length ? ` (${detalhes.join(', ')})` : ''}`;
  };
  const linhasPistas = d.revelacoes.map((r, n) => {
    const dela = d.pistas.filter((p) => p.revelacaoId === r.id);
    return [`Os agentes descobrem: ${r.texto.trim() || `revelação ${n + 1}`}`, ...dela.map(pistaTexto)].join('\n');
  });
  const soltas = d.pistas.filter((p) => !d.revelacoes.some((r) => r.id === p.revelacaoId));
  if (soltas.length) linhasPistas.push(['Outras pistas', ...soltas.map(pistaTexto)].join('\n'));
  secao('Pistas', linhasPistas);

  secao('NPCs', d.npcs.map((n) => [
    n.fichaId ? ficha(n.fichaId) : 'NPC sem ficha',
    quando('Sabe', n.sabe), quando('Esconde', n.esconde), quando('Reage', n.reacao),
  ].filter(Boolean).join('\n')));

  secao('Confronto', d.confrontos.map((c, n) => [
    `${c.nome.trim() || `Confronto ${n + 1}`}${c.fichas.length ? `: ${c.fichas.map((id) => `${ficha(id)}${(c.quantos?.[id] ?? 1) > 1 ? ` x${c.quantos[id]}` : ''}`).join(', ')}` : ''}`,
    c.tatica.trim(),
  ].filter(Boolean).join('\n')));

  secao('Clímax', [d.climax.texto.trim(), quando('Se der certo', d.climax.sucesso), quando('Se der errado', d.climax.fracasso), quando('Recompensas', d.climax.recompensas)]);

  return blocos.join('\n\n');
}
