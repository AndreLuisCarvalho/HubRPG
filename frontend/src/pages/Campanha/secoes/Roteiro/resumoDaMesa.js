import { PISTAS_POR_REVELACAO } from './missao';

/*
 * "Encerrar sessão" no modo mesa: monta o rascunho da sessão a partir do que foi marcado.
 *  - resumo (os jogadores leem): as pistas achadas NESTA sessão, com a cena;
 *  - notas do mestre: as notas rápidas, as pistas que faltam e as revelações em risco.
 * O texto segue o formato que a tela Sessões já entende (tópicos "1." e itens "- ").
 * mesa.jaAchadas = as pistas achadas nas sessões anteriores (não entram de novo no resumo).
 */
export function rascunhoDaSessao(missao, d) {
  const nomeCena = (id) => d.cenas.find((c) => c.id === id)?.nome || '';
  const comCena = (p) => `${p.texto || 'Pista sem texto'}${nomeCena(p.cenaId) ? ` (${nomeCena(p.cenaId)})` : ''}`;
  const achadas = new Set(d.mesa.encontradas);
  const antes = new Set(d.mesa.jaAchadas ?? []);
  const novas = d.pistas.filter((p) => achadas.has(p.id) && !antes.has(p.id));
  const faltam = d.pistas.filter((p) => !achadas.has(p.id));

  const resumo = [
    `Missão: ${missao.nome}`,
    '1. Pistas encontradas',
    ...(novas.length ? novas.map((p) => `- ${comCena(p)}`) : ['Nenhuma pista nova nesta sessão.']),
  ].join('\n');

  const notas = [];
  if (d.mesa.notas.length) {
    notas.push('## Notas da mesa');
    d.mesa.notas.forEach((n) => notas.push(`- ${n.quando}${nomeCena(n.cenaId) ? ` · ${nomeCena(n.cenaId)}` : ''} — ${n.texto}`));
  }
  if (faltam.length) {
    notas.push('## Pistas que faltam');
    faltam.forEach((p) => {
      const rev = d.revelacoes.find((r) => r.id === p.revelacaoId)?.texto;
      notas.push(`- ${comCena(p)}${rev ? ` → ${rev}` : ''}`);
    });
  }
  // Revelação em risco: ainda não descoberta e com menos pistas restantes do que a regra pede
  const risco = d.revelacoes
    .map((r) => {
      const delas = d.pistas.filter((p) => p.revelacaoId === r.id);
      return { r, achadas: delas.filter((p) => achadas.has(p.id)).length, restam: delas.filter((p) => !achadas.has(p.id)).length };
    })
    .filter((x) => x.achadas === 0 && x.restam < PISTAS_POR_REVELACAO);
  if (risco.length) {
    notas.push('## Revelações em risco');
    risco.forEach(({ r, restam }) => notas.push(`- ${r.texto || 'Revelação sem texto'}: nenhuma pista achada, ${restam === 1 ? 'resta 1' : `restam ${restam}`}`));
  }

  return { titulo: missao.nome, resumo, notas_mestre: notas.join('\n'), novas: novas.length };
}

/** "2026-11-30T21:40": agora (a sessão conta como jogada) */
export function agoraLocal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
