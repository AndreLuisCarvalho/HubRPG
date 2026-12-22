// Restauração: uma campanha volta como nova, com as ligações trocadas
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { subirApi } from './apoio.js';
import { carregarDoSite } from './navegador.js';

let t;
let carregar;
before(async () => {
  t = await subirApi();
  carregar = carregarDoSite(t.url);
});
after(() => t.fechar());

test('restauração: uma campanha volta como nova, com as ligações trocadas', async (teste) => {
  const { url, db, auth } = t;
  const conferir = (nome, ok) => teste.test(nome, () => assert.ok(ok));

  const dono = await auth.entrarComo({ googleSub: 'g-dono', email: 'dono@exemplo.test', nome: 'Dono', foto: '' });
  const jog = await auth.entrarComo({ googleSub: 'g-jog', email: 'jog@exemplo.test', nome: 'Jog', foto: '' });
  const tDono = auth.criarToken(dono);
  const tJog = auth.criarToken(jog);
  const ins = async (tabela, v) => (await db.run(
    `INSERT INTO ${tabela} (${Object.keys(v).join(', ')}) VALUES (${Object.keys(v).map(() => '?').join(', ')})`,
    ...Object.values(v).map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x)),
  )).lastInsertRowid;

  // Como cada linha deve ficar, dados os ids (os mesmos moldes servem para o original e para o restaurado)
  const enorme = `data:image/png;base64,${'ç😀a'.repeat(700_000)}`;
  const moldes = (n) => ({
    ficha1: { dados: { dado: { kit: { d20: { imagem: n.img, ficha: n.f1 }, d6: { imagem: 999, ficha: 'conta' } } }, inventario: [{ uid: 'u1', id: 'faca', catalogoId: n.item }] } },
    mapaPai: { dados: { pinos: [['mapa', n.m2], ['arquivo', n.arq], ['item', n.item], ['ficha', n.f1], ['sessao', n.ses], ['puzzle', n.puz]].map(([tipo, id], i) => ({ id: `p${i}`, link: { tipo, id: String(id) } })), tokens: [{ fichaId: n.f1, x: 1 }, { fichaId: n.f2, x: 2 }], regioes: [{ id: 'r', mapaId: n.m2 }] } },
    mapaFilho: { dados: { paiId: n.m1, regiaoId: 'r', pinos: [{ id: 'z', link: null }], grande: 'g'.repeat(150_000), ficha: { fichaId: n.f2 } } },
    sessao: { mapas: JSON.stringify([n.m1, n.m2]) },
    item: { dados: { liberado: true, lequeId: n.leq, sessaoId: n.ses, dono: { fichaId: n.f1, uid: 'u1', nome: 'A', ataqueId: 'atk' } } },
    leque: { dados: { cena: { missaoId: n.mis, cenaId: 'c1' }, sessaoId: n.ses } },
    missao: { dados: { sessoes: [n.ses], cenas: [{ id: 'c1', mapaId: n.m1, fichas: [n.f1, n.f2] }], confrontos: [{ id: 'k', cenaId: 'c1', fichas: [n.f2], quantos: { [n.f2]: 3 }, combateId: n.com }] } },
    combate: { dados: { vez: 'a', participantes: [{ id: 'a', fichaId: n.f1 }, { id: 'b', fichaId: n.f2, copia: true }], log: [{ dados: { alvo: 'a' } }], espolio: [{ itemId: n.item, fichaId: n.f1 }] } },
    puzzle: {
      dados: { ligacao: { missaoId: n.mis, cenaId: 'c1' }, recompensas: [{ tipo: 'arquivo', id: n.arq }, { tipo: 'item', id: n.item, para: 'quem' }, { tipo: 'mapa', id: n.m2 }, { tipo: 'pino', mapaId: n.m1, id: 'p0' }, { tipo: 'pista', missaoId: n.mis, id: 'x1' }] },
      estado: { penalidades: [{ id: 'n', fichas: [n.f1], pendentes: [n.f1] }], entregas: [{ id: 'e', itemId: n.item, fichaId: n.f1 }], registro: { sessaoId: n.ses }, dicasPor: { [n.u]: ['d1'] }, teste: { feitos: [{ usuarioId: n.u }] } },
    },
    roteiro: { dados: { ameaca: { fichaId: n.f2 }, faccoes: [{ id: 'fa', liderId: n.f2, membros: [n.f1, n.f2] }], verdade: { segredos: [{ id: 's', missaoId: n.mis }] } } },
  });

  const camp = await ins('campanhas', { nome: 'Original', codigo: 'AAA-111', endereco: 'e1', imagem: enorme, sistema_id: 'ordem-paranormal' });
  await ins('membros', { campanha_id: camp, usuario_id: dono, papel: 'mestre' });
  await ins('membros', { campanha_id: camp, usuario_id: jog, papel: 'jogador' });
  // Ids antigos deslocados, para um id que não foi trocado não passar por acaso
  for (const t of ['fichas', 'mapas', 'sessoes', 'arquivos', 'itens', 'leques', 'missoes', 'combates', 'puzzles']) {
    await db.run('UPDATE sqlite_sequence SET seq = seq + 50 WHERE name = ?', t);
  }
  const o = { u: jog };
  o.f1 = await ins('fichas', { campanha_id: camp, nome: 'Agente', dono_id: jog, imagem: enorme });
  o.f2 = await ins('fichas', { campanha_id: camp, nome: 'Monstro', tipo: 'monstro' });
  o.img = await ins('imagens_dado', { ficha_id: o.f1, imagem: 'data:dado' });
  o.m1 = await ins('mapas', { campanha_id: camp, nome: 'Pai', imagem: enorme, nevoa: 'limpa' });
  o.m2 = await ins('mapas', { campanha_id: camp, nome: 'Filho' });
  o.ses = await ins('sessoes', { campanha_id: camp, numero: 1 });
  o.arq = await ins('arquivos', { campanha_id: camp, titulo: 'Carta', conteudo: enorme });
  o.leq = await ins('leques', { campanha_id: camp, nome: 'L' });
  o.item = await ins('itens', { campanha_id: camp, nome: 'Faca' });
  o.mis = await ins('missoes', { campanha_id: camp, nome: 'M' });
  o.com = await ins('combates', { campanha_id: camp, nome: 'C', sessao_id: o.ses });
  o.puz = await ins('puzzles', { campanha_id: camp, nome: 'P' });
  const m = moldes(o);
  const atualizar = async (tabela, id, v) => {
    for (const [c, x] of Object.entries(v)) await db.run(`UPDATE ${tabela} SET ${c} = ? WHERE id = ?`, typeof x === 'string' ? x : JSON.stringify(x), id);
  };
  await atualizar('fichas', o.f1, m.ficha1);
  await atualizar('mapas', o.m1, m.mapaPai);
  await atualizar('mapas', o.m2, m.mapaFilho);
  await atualizar('sessoes', o.ses, m.sessao);
  await atualizar('itens', o.item, m.item);
  await atualizar('leques', o.leq, m.leque);
  await atualizar('missoes', o.mis, m.missao);
  await atualizar('combates', o.com, m.combate);
  await atualizar('puzzles', o.puz, m.puzzle);
  await db.run('UPDATE campanhas SET foco_mapa = ?, som_tocando = ? WHERE id = ?', o.m2, o.arq, camp);
  await ins('roteiros_campanha', { campanha_id: camp, ...m.roteiro });
  await ins('fundos_combate', { combate_id: o.com, imagem: enorme });
  await ins('parentes', { campanha_id: camp, ficha_id: o.f1, nome: 'Mãe' });
  await ins('notas', { campanha_id: camp, titulo: 'n', conteudo: 'texto' });
  await ins('personagens', { campanha_id: camp, nome: 'npc' });
  await ins('pistas_do_grupo', { campanha_id: camp, missao_id: o.mis, usuario_id: jog, texto: 't' });
  await ins('relatorios_mapa', { campanha_id: camp, sessao_id: o.ses, nome: 'r', miniatura_mestre: enorme, dados: { mapaId: o.m1 } });
  await ins('avisos', { campanha_id: camp, texto: 'Recado', criado_em: '2026-01-02 03:04:05' });

  const antesDeTudo = JSON.stringify(await Promise.all(['fichas', 'mapas', 'puzzles'].map((t) => db.all(`SELECT * FROM ${t} WHERE campanha_id = ? ORDER BY id`, camp))));

  // Navegador de mentira: Drive guarda o que foi enviado e devolve depois
  globalThis.localStorage = { getItem: () => tDono, setItem() {}, removeItem() {} };
  const real = globalThis.fetch;
  let enviado = null;
  const json = (x, extra) => new Response(JSON.stringify(x), { status: 200, ...extra });
  globalThis.fetch = async (alvo, opcoes = {}) => {
    const u = String(alvo);
    if (u.startsWith(url)) {
      if (opcoes.body && Buffer.byteLength(opcoes.body) > 4_400_000) throw new Error('pedido grande demais');
      return real(alvo, opcoes);
    }
    if (u.startsWith('https://www.googleapis.com/upload/')) return json({}, { headers: { Location: 'https://drive.falso/envio' } });
    if (u === 'https://drive.falso/envio') { enviado = opcoes.body; return json({ id: 'a1' }); }
    if (u.includes('alt=media')) return new Response(enviado);
    if (opcoes.method === 'POST') return json({ id: 'pasta' });
    return json({ files: [] });
  };
  const { fazerBackup, abrirCopia, restaurarCampanha } = await carregar();
  await fazerBackup('t');
  const copia = await abrirCopia('t', 'a1');

  // Jogador não restaura; rota não mexe em campanha que não veio de restauração
  const post = (caminho, token, corpo) => real(`${url}/api${caminho}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(corpo) });
  await conferir('jogador não restaura', (await post('/contas/backup/restaurar/campanha', tJog, { valores: { nome: 'x (restaurada)' } })).status === 403);
  await conferir('não escreve em campanha original', (await post(`/contas/backup/restaurar/${camp}/notas`, tDono, { valores: { titulo: 'x' } })).status === 404
    && (await post(`/contas/backup/restaurar/${camp}/fichas/${o.f1}`, tDono, { coluna: 'nome', valor: 'x' })).status === 404);

  const { id: nova, nome } = await restaurarCampanha(copia, camp, dono);
  await conferir('volta como campanha nova', nova !== camp && nome === 'Original (restaurada)');
  await conferir('a original não foi tocada', antesDeTudo === JSON.stringify(await Promise.all(['fichas', 'mapas', 'puzzles'].map((t) => db.all(`SELECT * FROM ${t} WHERE campanha_id = ? ORDER BY id`, camp)))));

  const um = (tabela, extra = '') => db.get(`SELECT * FROM ${tabela} WHERE campanha_id = ? ${extra} ORDER BY id LIMIT 1`, nova);
  const [f1, f2, m1, m2, ses, arq, leq, item, mis, com, puz] = [
    await um('fichas', "AND nome = 'Agente'"), await um('fichas', "AND nome = 'Monstro'"), await um('mapas', "AND nome = 'Pai'"), await um('mapas', "AND nome = 'Filho'"),
    await um('sessoes'), await um('arquivos'), await um('leques'), await um('itens'), await um('missoes'), await um('combates'), await um('puzzles'),
  ];
  const img = await db.get('SELECT * FROM imagens_dado WHERE ficha_id = ?', f1.id);
  const n = { u: jog, f1: f1.id, f2: f2.id, img: img.id, m1: m1.id, m2: m2.id, ses: ses.id, arq: arq.id, leq: leq.id, item: item.id, mis: mis.id, com: com.id, puz: puz.id };
  await conferir('os ids mudaram', Object.keys(n).filter((k) => k !== 'u').every((k) => n[k] !== o[k]));
  const e = moldes(n);
  const roteiro = await db.get('SELECT dados FROM roteiros_campanha WHERE campanha_id = ?', nova);
  for (const [rotulo, linha, esperado] of [
    ['ficha (kit de dados, inventário)', f1, e.ficha1], ['mapa (pinos, agentes, cômodos)', m1, e.mapaPai], ['mapa filho (grande)', m2, e.mapaFilho],
    ['item', item, e.item], ['leque', leq, e.leque], ['missão', mis, e.missao], ['combate', com, e.combate], ['puzzle', puz, e.puzzle], ['roteiro', roteiro, e.roteiro],
  ]) {
    const ok = Object.entries(esperado).every(([c, v]) => isDeepStrictEqual(JSON.parse(linha[c]), JSON.parse(JSON.stringify(v))));
    await conferir(`ligações: ${rotulo}`, ok);
  }
  const campanha = await db.get('SELECT * FROM campanhas WHERE id = ?', nova);
  await conferir('imagens grandes iguais', [campanha.imagem, f1.imagem, m1.imagem, arq.conteudo].every((x) => x === enorme)
    && (await db.get('SELECT imagem FROM fundos_combate WHERE combate_id = ?', com.id)).imagem === enorme);
  await conferir('código e endereço novos', campanha.codigo !== 'AAA-111' && campanha.endereco !== 'e1');
  await conferir('foco no mapa novo e som parado', campanha.foco_mapa === m2.id && !campanha.som_tocando);
  await conferir('sessão: mapas novos', ses.mapas === e.sessao.mapas);
  await conferir('combate na sessão nova', com.sessao_id === ses.id);
  await conferir('dono do agente mantido', f1.dono_id === jog);
  await conferir('membros voltam', (await db.all('SELECT * FROM membros WHERE campanha_id = ?', nova)).length === 2);
  const parente = await um('parentes');
  const rel = await um('relatorios_mapa');
  const pista = await um('pistas_do_grupo');
  const aviso = await um('avisos');
  assert.deepEqual([aviso?.texto, aviso?.criado_em], ['Recado', '2026-01-02 03:04:05']);
  await conferir('parente, relatório e pista', parente.ficha_id === f1.id && rel.sessao_id === ses.id && rel.miniatura_mestre === enorme && JSON.parse(rel.dados).mapaId === m1.id && pista.missao_id === mis.id);
  await conferir('nota e personagem', Boolean(await um('notas')) && Boolean(await um('personagens')));
  await conferir('a campanha abre para o jogador', (await real(`${url}/api/campanhas/${nova}/mapas`, { headers: { Authorization: `Bearer ${tJog}` } })).status === 200);

  // Banco refeito: contas com outros números e uma que sumiu
  await db.run('DELETE FROM membros WHERE usuario_id = ?', dono);
  const outra = structuredClone(copia);
  outra.tabelas.usuarios = outra.tabelas.usuarios.map((u) => (u.id === dono ? { ...u, google_sub: 'sumiu' } : u));
  const { id: orfa } = await restaurarCampanha(outra, camp, dono);
  const membros = await db.all('SELECT usuario_id, papel FROM membros WHERE campanha_id = ?', orfa);
  await conferir('sem o mestre antigo, o dono vira mestre', membros.some((x) => x.usuario_id === dono && x.papel === 'mestre'));
  globalThis.fetch = real;
});
