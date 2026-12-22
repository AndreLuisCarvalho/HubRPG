/*
 * "Coisas liberadas" do painel Novidades: quando o mestre libera um item, arquivo ou puzzle, ou revela
 * um mapa, o banco anota a hora. São gatilhos do SQLite, para valer em qualquer rota que grave "dados".
 * Aqui não se decide quem vê: isso é conferido na hora de mostrar (routes/novidades.js).
 */
const marcado = (linha, campo) =>
  `(CASE WHEN json_valid(${linha}.dados) THEN coalesce(json_extract(${linha}.dados, '$.${campo}'), 0) ELSE 0 END)`;

// A condição de "a mesa vê" de cada tabela
const REGRAS = {
  itens: (l) => marcado(l, 'liberado'),
  arquivos: (l) => marcado(l, 'liberado'),
  puzzles: (l) => marcado(l, 'liberado'),
  mapas: (l) => `NOT ${marcado(l, 'oculto')}`,
};

export async function criarLiberacoes(db) {
  await db.run(`CREATE TABLE IF NOT EXISTS liberacoes (
    tabela      TEXT NOT NULL,
    item_id     INTEGER NOT NULL,
    campanha_id INTEGER NOT NULL,
    quando      TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tabela, item_id)
  )`);
  for (const [tabela, ve] of Object.entries(REGRAS)) {
    const anotar = `INSERT OR REPLACE INTO liberacoes (tabela, item_id, campanha_id) VALUES ('${tabela}', NEW.id, NEW.campanha_id);`;
    await db.run(`CREATE TRIGGER IF NOT EXISTS liberou_ao_criar_${tabela} AFTER INSERT ON ${tabela}
      WHEN ${ve('NEW')} BEGIN ${anotar} END`);
    await db.run(`CREATE TRIGGER IF NOT EXISTS liberou_ao_mudar_${tabela} AFTER UPDATE OF dados ON ${tabela}
      WHEN ${ve('NEW')} AND NOT ${ve('OLD')} BEGIN ${anotar} END`);
    await db.run(`CREATE TRIGGER IF NOT EXISTS liberacao_apagada_${tabela} AFTER DELETE ON ${tabela}
      BEGIN DELETE FROM liberacoes WHERE tabela = '${tabela}' AND item_id = OLD.id; END`);
  }
}
