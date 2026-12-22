import { api } from '../services/api';
import { baixarCopia } from './backup';
import { trocarId, valorNovo } from './remapear';

/*
 * Devolve uma campanha de uma cópia como campanha NOVA (nada do que existe é apagado).
 * 1) cria a campanha e as linhas, anotando os ids novos; 2) com todos os ids conhecidos, troca as
 * referências e manda o que é grande (imagem, PDF) em pedaços.
 */
const GRANDE = 100_000;
const PEDACO = 900_000;

// A ordem importa: quem é dono de outra coisa vem antes (ficha antes das imagens dela…)
const ORDEM = [
  'fichas', 'imagens_dado', 'mapas', 'sessoes', 'arquivos', 'itens', 'leques', 'missoes', 'combates',
  'fundos_combate', 'puzzles', 'personagens', 'notas', 'parentes', 'membros', 'roteiros_campanha',
  'pistas_do_grupo', 'relatorios_mapa', 'avisos',
];
// Precisam de um id já conhecido para a linha poder ser criada
const NA_CRIACAO = { imagens_dado: ['ficha_id', 'usuario_id'], fundos_combate: ['combate_id'], parentes: ['ficha_id'], membros: ['usuario_id'], pistas_do_grupo: ['usuario_id'] };

/** As campanhas que há dentro de uma cópia */
export const campanhasDa = (copia) => copia.tabelas.campanhas.map((c) => ({ id: c.id, nome: c.nome }));

/** As linhas de cada tabela que são desta campanha */
function linhasDa(copia, campanhaId) {
  const t = copia.tabelas;
  const linhas = Object.fromEntries(ORDEM.map((nome) => [nome, (t[nome] ?? []).filter((l) => l.campanha_id === campanhaId)]));
  const fichas = new Set(linhas.fichas.map((f) => f.id));
  const combates = new Set(linhas.combates.map((c) => c.id));
  linhas.imagens_dado = (t.imagens_dado ?? []).filter((i) => fichas.has(i.ficha_id));
  linhas.fundos_combate = (t.fundos_combate ?? []).filter((f) => combates.has(f.combate_id));
  return linhas;
}

/** Corta o texto sem partir um emoji ao meio */
export function pedacos(texto, tamanho = PEDACO) {
  const partes = [];
  for (let i = 0; i < texto.length;) {
    let fim = Math.min(texto.length, i + tamanho);
    const ultimo = texto.charCodeAt(fim - 1);
    if (fim < texto.length && ultimo >= 0xd800 && ultimo <= 0xdbff) fim -= 1;
    partes.push(texto.slice(i, fim));
    i = fim;
  }
  return partes;
}

// Colunas da campanha que ficam como foram criadas
const FIXAS_DA_CAMPANHA = ['codigo', 'endereco', 'nome', 'vitrine_ficha', 'som_tocando'];

const grande = (v) => typeof v === 'string' && v.length > GRANDE;

async function gravar(campanha, tabela, id, coluna, valor) {
  if (typeof valor !== 'string') return api.restaurarColuna(campanha, tabela, id, { coluna, valor });
  let anexar = false;
  for (const parte of pedacos(valor)) {
    await api.restaurarColuna(campanha, tabela, id, { coluna, valor: parte, anexar });
    anexar = true;
  }
  return null;
}

export async function restaurarCampanha(copia, campanhaId, meuId, onProgresso = () => {}) {
  const original = copia.tabelas.campanhas.find((c) => c.id === campanhaId);
  if (!original) throw new Error('Essa campanha não está na cópia');
  const linhas = linhasDa(copia, campanhaId);
  const ids = Object.fromEntries(['campanhas', 'usuarios', ...ORDEM].map((n) => [n, new Map()]));

  // As contas são reconhecidas pelo login, não pelo número (o banco pode ter sido refeito)
  const { ids: porLogin } = await api.restaurarContas(copia.tabelas.usuarios.map((u) => u.google_sub));
  for (const u of copia.tabelas.usuarios) {
    if (porLogin[u.google_sub]) ids.usuarios.set(u.id, porLogin[u.google_sub]);
  }
  linhas.membros = linhas.membros.filter((m) => ids.usuarios.has(m.usuario_id));
  linhas.pistas_do_grupo = linhas.pistas_do_grupo.filter((p) => ids.usuarios.has(p.usuario_id));

  // Passo 1: cria tudo, ainda sem o que é grande
  const semGrandes = (l) => Object.fromEntries(Object.entries(l).map(([c, v]) => [c, grande(v) ? '' : v]));
  const nome = `${original.nome} (restaurada)`;
  const { id: nova } = await api.restaurarCampanha({ ...semGrandes(original), nome, foco_mapa: null, vitrine_ficha: null, som_tocando: null });
  ids.campanhas.set(campanhaId, nova);

  const total = ORDEM.reduce((n, t) => n + linhas[t].length, 0);
  const criadas = [];
  let feitas = 0;
  for (const tabela of ORDEM) {
    for (const linha of linhas[tabela]) {
      const valores = semGrandes(linha);
      for (const coluna of NA_CRIACAO[tabela] ?? []) valores[coluna] = valorNovo(ids, tabela, coluna, linha[coluna]);
      const { id } = await api.restaurarLinha(nova, tabela, valores);
      if (linha.id !== undefined) ids[tabela].set(linha.id, id);
      criadas.push({ tabela, id, linha, valores });
      feitas += 1;
      onProgresso(`Restaurando… ${Math.round((feitas / Math.max(total, 1)) * 90)}%`);
    }
  }
  // Sem mestre (a conta antiga não existe mais): quem restaura vira o mestre
  if (!linhas.membros.some((m) => m.papel === 'mestre')) {
    await api.restaurarLinha(nova, 'membros', { usuario_id: meuId, papel: 'mestre' });
  }

  // Passo 2: referências novas e o que é grande
  onProgresso('Ligando as peças e enviando as imagens…');
  criadas.push({ tabela: 'campanhas', id: nova, linha: original, valores: { ...semGrandes(original), foco_mapa: null } });
  for (const { tabela, id, linha, valores } of criadas) {
    if (tabela === 'membros') continue;
    for (const [coluna, antigo] of Object.entries(linha)) {
      if (['id', 'campanha_id'].includes(coluna) || (tabela === 'campanhas' && FIXAS_DA_CAMPANHA.includes(coluna))) continue;
      if (NA_CRIACAO[tabela]?.includes(coluna)) continue;
      const final = tabela === 'campanhas' && coluna === 'foco_mapa' && antigo ? trocarId(ids, 'mapas', antigo) : valorNovo(ids, tabela, coluna, antigo);
      if (final !== valores[coluna]) await gravar(nova, tabela, id || linha.combate_id, coluna, final);
    }
  }
  return { id: nova, nome };
}

/** Baixa uma cópia do Drive (o conteúdo compactado) e devolve o objeto */
export async function abrirCopia(token, arquivoId) {
  const resposta = await baixarCopia(token, arquivoId);
  const texto = await new Response(resposta.body.pipeThrough(new DecompressionStream('gzip'))).text();
  const copia = JSON.parse(texto);
  if (copia.formato !== 1 || !copia.tabelas?.campanhas) throw new Error('Este arquivo não é uma cópia do HubRPG');
  return copia;
}
