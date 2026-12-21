// Diz quantas sessões estão ao vivo agora (o botão "iniciar sessão" do mestre). Roda DENTRO do contêiner do servidor:
//   docker compose exec -T api node scripts/sessoesAoVivo.js
// A última linha é "AO_VIVO=<número>"; scripts/atualizar.js usa isso para não derrubar a mesa.
import { createClient } from '@libsql/client';

const cliente = createClient({ url: process.env.TURSO_DATABASE_URL ?? 'file:/data/hubrpg.sqlite' });
const { rows } = await cliente.execute('SELECT COUNT(*) AS n FROM sessoes WHERE ao_vivo = 1');
console.log(`AO_VIVO=${rows[0].n}`);
cliente.close();
