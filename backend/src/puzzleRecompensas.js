import { randomBytes } from 'node:crypto';
import { db } from './db.js';
import { publicar } from './tempoReal.js';

/*
 * O que um puzzle resolvido libera (dados.recompensas), e o registro na sessão.
 *   { tipo: 'arquivo', id }            libera o arquivo (e destranca, se tiver senha)
 *   { tipo: 'item', id, para }         'grupo' = libera o item · 'quem' = vai para o agente de quem resolveu
 *   { tipo: 'mapa', id }               revela o mapa
 *   { tipo: 'pino', mapaId, id }       mostra um pino oculto do mapa
 *   { tipo: 'pista', missaoId, id }    marca a pista do Roteiro como encontrada (vai para o mural)
 * Tudo sai na hora em que resolve; recomeçar o puzzle não desfaz.
 * Item para quem resolveu: quem põe na ficha é a tela do dono (a cópia na ficha é montada pelas regras
 * do sistema, no site) — fica em estado.entregas até ela pedir /aplicar, como o lado negativo.
 */

const lerJson = (t) => { try { return JSON.parse(t || '{}'); } catch { return {}; } };
const novoId = () => randomBytes(6).toString('hex');
const curto = (t, n = 60) => { const s = String(t ?? '').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

async function primeiroAgente(campanhaId, usuarioId) {
  const f = await db.get("SELECT id FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id = ? ORDER BY id LIMIT 1", campanhaId, usuarioId);
  return f?.id ?? null;
}

// Avisa a campanha, como o PUT do mestre avisaria (com "liberou" para o aviso dos jogadores)
const avisar = (campanhaId, tabela, id, extra = {}) => publicar(campanhaId, { tabela, id, acao: 'mudou', origem: null, ...extra });

/**
 * Libera as recompensas. Devolve { dadas: [{ tipo, id, nome, link }], entregas: [...] } para o estado.
 * O que não existe mais (apagado depois) é pulado em silêncio.
 */
export async function darRecompensas(campanhaId, d, usuarioId) {
  const dadas = [];
  const entregas = [];
  for (const r of Array.isArray(d.recompensas) ? d.recompensas : []) {
    // Arquivo, item e mapa têm id numérico; pino e pista, um texto curto (dentro do mapa / da missão)
    const id = Number(r?.id);
    const temId = r?.tipo === 'pino' || r?.tipo === 'pista' ? String(r.id ?? '').trim() : id;
    if (!temId) continue;

    if (r.tipo === 'arquivo') {
      const a = await db.get('SELECT titulo, dados FROM arquivos WHERE id = ? AND campanha_id = ?', id, campanhaId);
      if (!a) continue;
      const ad = lerJson(a.dados);
      const antes = Boolean(ad.liberado);
      await db.run('UPDATE arquivos SET dados = ? WHERE id = ?', JSON.stringify({ ...ad, liberado: true, ...(ad.senha && { destrancado: true }) }), id);
      await avisar(campanhaId, 'arquivos', id, antes ? {} : { liberou: { tipo: 'arquivo', nome: a.titulo } });
      dadas.push({ tipo: 'arquivo', id, nome: a.titulo, link: `arquivos?abrir=${id}` });
    } else if (r.tipo === 'item') {
      const i = await db.get('SELECT nome, dados FROM itens WHERE id = ? AND campanha_id = ?', id, campanhaId);
      if (!i) continue;
      const idd = lerJson(i.dados);
      const fichaId = r.para === 'quem' && !idd.dono ? await primeiroAgente(campanhaId, usuarioId) : null;
      if (fichaId) {
        entregas.push({ id: novoId(), itemId: id, fichaId, pendente: true });
        dadas.push({ tipo: 'item', id, nome: i.nome, link: `itens?abrir=${id}`, para: 'quem' });
      } else {
        // Para o grupo (ou quem resolveu não tem agente, ou o item já está com alguém): libera
        const antes = Boolean(idd.liberado);
        await db.run('UPDATE itens SET dados = ? WHERE id = ?', JSON.stringify({ ...idd, liberado: true }), id);
        await avisar(campanhaId, 'itens', id, antes ? {} : { liberou: { tipo: 'item', nome: i.nome } });
        dadas.push({ tipo: 'item', id, nome: i.nome, link: `itens?abrir=${id}` });
      }
    } else if (r.tipo === 'mapa') {
      const m = await db.get('SELECT nome, dados FROM mapas WHERE id = ? AND campanha_id = ?', id, campanhaId);
      if (!m) continue;
      const md = lerJson(m.dados);
      if (md.oculto) await db.run('UPDATE mapas SET dados = ? WHERE id = ?', JSON.stringify({ ...md, oculto: false }), id);
      await avisar(campanhaId, 'mapas', id, { leve: true, ...(md.oculto && { liberou: { tipo: 'mapa', nome: m.nome } }) });
      dadas.push({ tipo: 'mapa', id, nome: m.nome, link: 'mapas' });
    } else if (r.tipo === 'pino') {
      const mapaId = Number(r.mapaId);
      const m = mapaId && await db.get('SELECT nome, dados FROM mapas WHERE id = ? AND campanha_id = ?', mapaId, campanhaId);
      if (!m) continue;
      const md = lerJson(m.dados);
      const pinos = Array.isArray(md.pinos) ? md.pinos : [];
      // O id do pino é um texto curto (o form manda como veio do mapa)
      const pino = pinos.find((x) => String(x.id) === String(r.id));
      if (!pino) continue;
      await db.run('UPDATE mapas SET dados = ? WHERE id = ?', JSON.stringify({ ...md, pinos: pinos.map((x) => (x === pino ? { ...x, oculto: false } : x)) }), mapaId);
      await avisar(campanhaId, 'mapas', mapaId, { leve: true });
      dadas.push({ tipo: 'pino', id: pino.id, nome: `${pino.nome || 'Pino'} (${m.nome})`, link: 'mapas', oculto: Boolean(md.oculto) });
    } else if (r.tipo === 'pista') {
      const missaoId = Number(r.missaoId);
      const mi = missaoId && await db.get('SELECT dados FROM missoes WHERE id = ? AND campanha_id = ?', missaoId, campanhaId);
      if (!mi) continue;
      const md = lerJson(mi.dados);
      const pista = (md.pistas ?? []).find((x) => String(x.id) === String(r.id));
      if (!pista) continue;
      const encontradas = md.mesa?.encontradas ?? [];
      if (!encontradas.includes(pista.id)) {
        await db.run('UPDATE missoes SET dados = ? WHERE id = ?', JSON.stringify({ ...md, mesa: { ...md.mesa, encontradas: [...encontradas, pista.id] } }), missaoId);
        await avisar(campanhaId, 'missoes', missaoId);
      }
      dadas.push({ tipo: 'pista', id: pista.id, nome: curto(pista.texto) || 'Pista', link: 'investigacao' });
    }
  }
  return { dadas, entregas };
}

/*
 * Registro na sessão: a sessão mais recente que já aconteceu (a de maior número sem data no futuro).
 * O puzzle guarda { sessaoId, texto } e a aba Sessões mostra os puzzles de cada sessão (como os combates).
 */
export async function registrarNaSessao(campanhaId, texto) {
  const agora = new Date().toISOString().slice(0, 16);
  const s = await db.get(
    "SELECT id FROM sessoes WHERE campanha_id = ? AND (data IS NULL OR data = '' OR data <= ?) ORDER BY numero DESC, id DESC LIMIT 1",
    campanhaId, agora,
  );
  if (!s) return null;
  await publicar(campanhaId, { tabela: 'sessoes', id: s.id, acao: 'mudou', origem: null });
  return { sessaoId: s.id, texto: curto(texto, 200), em: new Date().toISOString() };
}

/** "resolvido por Ana · 3 tentativas · 2 dicas" */
export function textoDoRegistro(d, e, como) {
  const tentativas = (e.log ?? []).filter((l) => !l.tempo).length;
  const dicas = new Set([...(e.dicas ?? []), ...Object.values(e.dicasPor ?? {}).flat()]).size;
  return [
    como,
    `${tentativas} tentativa${tentativas === 1 ? '' : 's'}`,
    dicas ? `${dicas} dica${dicas === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(' · ');
}
