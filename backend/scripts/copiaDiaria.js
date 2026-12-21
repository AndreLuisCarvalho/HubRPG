// Copia o banco para /data/copias/ (uma por dia, guarda as últimas 7). Roda DENTRO do contêiner:
//   docker compose exec -T api node scripts/copiaDiaria.js
// A cópia usa VACUUM INTO: é consistente mesmo com o servidor escrevendo. Fica no MESMO disco, então não
// protege contra perder o disco; para isso há o backup do Drive. Serve para voltar atrás de um erro.
import { createClient } from '@libsql/client';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

export async function copiarParaPasta({ url, pasta, guardar = 7, hoje = new Date() }) {
  mkdirSync(pasta, { recursive: true });
  const nome = `hubrpg-${hoje.toISOString().slice(0, 10)}.sqlite`;
  const destino = path.join(pasta, nome);
  rmSync(destino, { force: true });
  const cliente = createClient({ url });
  try {
    await cliente.execute(`VACUUM INTO '${destino.replaceAll("'", "''")}'`);
  } finally {
    cliente.close();
  }
  const antigas = readdirSync(pasta).filter((f) => /^hubrpg-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f)).sort().slice(0, -guardar);
  for (const f of antigas) rmSync(path.join(pasta, f), { force: true });
  return { destino, apagadas: antigas };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('copiaDiaria.js')) {
  const url = process.env.TURSO_DATABASE_URL ?? 'file:/data/hubrpg.sqlite';
  const { destino, apagadas } = await copiarParaPasta({ url, pasta: '/data/copias' });
  console.log(`Cópia salva em ${destino} (${apagadas.length} antiga(s) apagada(s)).`);
}
