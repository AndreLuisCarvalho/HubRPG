import { Router } from 'express';
import { db } from '../db.js';
import { ehMestre } from '../permissoes.js';
 
/**
 * Cria as rotas de um tipo de item que pertence a uma campanha.
 * tabela:      nome da tabela no banco
 * campos:      campos aceitos e seus valores padrão
 * obrigatorio: campo que não pode ficar vazio (opcional)
 * ordem:       ordenação da listagem
 * preparar:    ajuste dos dados antes de criar (opcional, pode ser async)
 * jogador:     o que o JOGADOR pode (o mestre pode tudo):
 *   ler:    false (nada) | true (tudo) | async (itens, req) => itens que ele vê (filtra/limpa)
 *   editar: true = pode editar (PUT) os itens que vê (ex.: combate, para agir na luta)
 *   limpar: (corpo, atual) => corpo que vale (tira do pedido do jogador o que ele não pode mudar)
 *   Criar e excluir são sempre do mestre.
 */
export function criarRotasDeItens({ tabela, campos, obrigatorio, ordem = 'id', preparar, jogador = {} }) {
  const router = Router({ caseSensitive: true });
  const nomesCampos = Object.keys(campos);

  const buscarItem = (id) => db.get(`SELECT * FROM ${tabela} WHERE id = ?`, Number(id));
  const campanhaExiste = (id) => db.get('SELECT id FROM campanhas WHERE id = ?', Number(id));
  const proibido = (res) => res.status(403).json({ erro: 'Só o mestre pode fazer isso' });

  // O que o jogador enxerga de uma lista de itens
  async function filtrar(itens, req) {
    if (ehMestre(req)) return itens;
    if (!jogador.ler) return null;
    return jogador.ler === true ? itens : jogador.ler(itens, req);
  }

  // Listar itens de uma campanha
  router.get(`/campanhas/:campanhaId/${tabela}`, async (req, res) => {
    const campanhaId = Number(req.params.campanhaId);
    if (!(await campanhaExiste(campanhaId))) return res.status(404).json({ erro: 'Campanha não encontrada' });

    const itens = await filtrar(await db.all(`SELECT * FROM ${tabela} WHERE campanha_id = ? ORDER BY ${ordem}`, campanhaId), req);
    if (!itens) return proibido(res);
    res.json(itens);
  });

  // Um item só (o que o aviso do tempo real disse que mudou), filtrado como a lista
  router.get(`/${tabela}/:id`, async (req, res, next) => {
    if (!/^\d+$/.test(req.params.id)) return next();   // /combates/12/fundo e afins seguem
    const item = await buscarItem(req.params.id);
    if (!item) return res.status(404).json({ erro: 'Item não encontrado' });
    const visto = (await filtrar([item], req))?.[0];
    if (!visto) return res.status(404).json({ erro: 'Item não encontrado' });
    res.json(visto);
  });

  // Criar item numa campanha
  router.post(`/campanhas/:campanhaId/${tabela}`, async (req, res) => {
    if (!ehMestre(req)) return proibido(res);
    const campanhaId = Number(req.params.campanhaId);
    if (!(await campanhaExiste(campanhaId))) return res.status(404).json({ erro: 'Campanha não encontrada' });

    let dados = req.body ?? {};
    if (obrigatorio && !dados[obrigatorio]) {
      return res.status(400).json({ erro: `O campo "${obrigatorio}" é obrigatório` });
    }
    if (preparar) dados = await preparar(dados, campanhaId);
 
    const valores = nomesCampos.map((campo) => dados[campo] ?? campos[campo]);
    const marcadores = nomesCampos.map(() => '?').join(', ');
 
    const resultado = await db.run(
      `INSERT INTO ${tabela} (campanha_id, ${nomesCampos.join(', ')}) VALUES (?, ${marcadores})`,
      campanhaId, ...valores,
    );
 
    res.status(201).json(await buscarItem(resultado.lastInsertRowid));
  });
 
  // Editar item
  router.put(`/${tabela}/:id`, async (req, res) => {
    const atual = await buscarItem(req.params.id);
    if (!atual) return res.status(404).json({ erro: 'Item não encontrado' });
    if (!ehMestre(req) && !(jogador.editar && (await filtrar([atual], req))?.length)) return proibido(res);

    // O jogador só muda o que a regra deixa (ex.: no combate, não troca quem está oculto)
    const corpo = !ehMestre(req) && jogador.limpar ? await jogador.limpar(req.body ?? {}, atual, req) : (req.body ?? {});
    const item = { ...atual, ...corpo };
    const atribuicoes = nomesCampos.map((campo) => `${campo} = ?`).join(', ');
 
    await db.run(
      `UPDATE ${tabela} SET ${atribuicoes} WHERE id = ?`,
      ...nomesCampos.map((campo) => item[campo] ?? campos[campo]), atual.id,
    );

    // O jogador recebe de volta só o que ele pode ver
    const salvo = await buscarItem(atual.id);
    res.json(ehMestre(req) ? salvo : ((await filtrar([salvo], req)) ?? [])[0] ?? {});
  });
 
  // Excluir item
  router.delete(`/${tabela}/:id`, async (req, res) => {
    if (!ehMestre(req)) return proibido(res);
    const resultado = await db.run(`DELETE FROM ${tabela} WHERE id = ?`, Number(req.params.id));
    if (resultado.changes === 0) return res.status(404).json({ erro: 'Item não encontrado' });
    res.status(204).end();
  });
 
  return router;
}
 