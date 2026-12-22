import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('liberadas: o jogador sabe do que passou a ver; o que não vê não aparece', async (t) => {
  const { api, conta, db, fechar } = await subirApi();
  t.after(fechar);
  const mestre = await conta('mestre');
  const jogador = await conta('jogador');
  const fora = await conta('fora');
  const c = (await api('POST', '/campanhas', mestre.token, { nome: 'Mesa', sistema_id: 'ordem-paranormal' })).corpo;
  await api('POST', '/campanhas/entrar', jogador.token, { codigo: c.codigo });
  const criar = (tabela, v) => db.run(
    `INSERT INTO ${tabela} (campanha_id, ${Object.keys(v).join(', ')}) VALUES (?, ${Object.keys(v).map(() => '?').join(', ')})`,
    c.id, ...Object.values(v),
  );
  const vistas = async (quem) => (await api('GET', '/novidades', quem.token)).corpo.liberadas.map((l) => `${l.tipo}:${l.nome}`).sort();

  const item = (await api('POST', `/campanhas/${c.id}/itens`, mestre.token, { nome: 'Chave', dados: '{}' })).corpo;
  await criar('mapas', { nome: 'Porão', dados: '{"oculto":true}' });
  await criar('mapas', { nome: 'Praça', dados: '{}' });
  await criar('arquivos', { titulo: 'Carta', dados: '{"liberado":true}' });
  await criar('arquivos', { titulo: 'De outro', dados: '{"liberado":true,"para":[999]}' });
  await criar('puzzles', { nome: 'Cofre', dados: '{"liberado":false}' });
  await criar('itens', { nome: 'Quebrado', dados: 'não é json' });

  assert.deepEqual(await vistas(jogador), ['arquivo:Carta', 'mapa:Praça']);
  assert.deepEqual(await vistas(mestre), []);   // quem libera não precisa ser avisado
  assert.deepEqual(await vistas(fora), []);

  await api('PUT', `/itens/${item.id}`, mestre.token, { dados: '{"liberado":true}' });
  assert.deepEqual(await vistas(jogador), ['arquivo:Carta', 'item:Chave', 'mapa:Praça']);
  // Recolhido: some; liberado de novo: volta
  await api('PUT', `/itens/${item.id}`, mestre.token, { dados: '{"liberado":false}' });
  assert.deepEqual(await vistas(jogador), ['arquivo:Carta', 'mapa:Praça']);

  await db.run("UPDATE liberacoes SET quando = datetime('now', '-31 days')");
  assert.deepEqual(await vistas(jogador), []);
  await api('PUT', `/itens/${item.id}`, mestre.token, { dados: '{"liberado":true}' });
  assert.deepEqual(await vistas(jogador), ['item:Chave']);

  // Item criado já liberado: a resposta continua sendo o item (o gatilho grava em outra tabela)
  const pronto = (await api('POST', `/campanhas/${c.id}/itens`, mestre.token, { nome: 'Lanterna', dados: '{"liberado":true}' })).corpo;
  assert.equal(pronto.nome, 'Lanterna');
  assert.equal((await db.get('SELECT nome FROM itens WHERE id = ?', pronto.id)).nome, 'Lanterna');

  // Planta visível dentro de um mapa oculto: nada até o mapa de fora aparecer
  const fora_ = (await criar('mapas', { nome: 'Hospital', dados: '{"oculto":true}' })).lastInsertRowid;
  await criar('mapas', { nome: 'Cirurgia', dados: JSON.stringify({ paiId: Number(fora_) }) });
  assert.deepEqual(await vistas(jogador), ['item:Chave', 'item:Lanterna']);
  await db.run("UPDATE mapas SET dados = '{}' WHERE id = ?", fora_);
  assert.deepEqual(await vistas(jogador), ['item:Chave', 'item:Lanterna', 'mapa:Cirurgia', 'mapa:Hospital']);

  await api('DELETE', `/campanhas/${c.id}`, mestre.token);
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM liberacoes')).n, 0);
});
