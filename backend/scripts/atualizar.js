// Publica a API no servidor da AWS, mas só se não houver sessão ao vivo (reiniciar derruba a API por alguns segundos).
// Uso (dentro da pasta backend):
//   npm run atualizar             → confere a sessão ao vivo e publica
//   npm run atualizar -- --forcar → publica mesmo assim (sessão esquecida ligada, ou primeira publicação)
// Precisa de (no seu PC): SERVIDOR_SSH="ubuntu@IP-DO-SERVIDOR" e, se usar chave baixada do Lightsail,
// CHAVE_SSH="C:/caminho/chave.pem". Opcional: SERVIDOR_PASTA (padrão "mestria").
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';

const pasta = path.join(import.meta.dirname, '..');
const forcar = process.argv.includes('--forcar');
const servidor = process.env.SERVIDOR_SSH;
const destino = process.env.SERVIDOR_PASTA ?? 'mestria';

const opcoesSsh = ['-o', 'StrictHostKeyChecking=accept-new', ...(process.env.CHAVE_SSH ? ['-i', process.env.CHAVE_SSH] : [])];

/** Lê "AO_VIVO=<n>" da saída do script que roda no servidor; null se não achou */
export function lerAoVivo(saida) {
  const achou = /AO_VIVO=(\d+)/.exec(saida ?? '');
  return achou ? Number(achou[1]) : null;
}

function ssh(comando) {
  return spawnSync('ssh', [...opcoesSsh, servidor, comando], { encoding: 'utf8' });
}

if (process.argv[1]?.endsWith('atualizar.js')) {
  if (!servidor) {
    console.error('Defina SERVIDOR_SSH (ex.: ubuntu@15.229.1.2). Veja docs/ARQUITETURA.md.');
    process.exit(1);
  }
  if (!/^[\w.-]+@[\w.-]+$/.test(servidor) || !/^[\w.-]+$/.test(destino)) {
    console.error('SERVIDOR_SSH ou SERVIDOR_PASTA com caracteres inválidos.');
    process.exit(1);
  }

  if (!forcar) {
    const r = ssh(`cd ${destino} && docker compose exec -T api node scripts/sessoesAoVivo.js`);
    const aoVivo = lerAoVivo(r.stdout);
    if (aoVivo === null) {
      console.error('Não consegui saber se há sessão ao vivo (servidor parado, sem acesso ou primeira publicação?).');
      console.error('Se é a primeira publicação ou você tem certeza, rode: npm run atualizar -- --forcar');
      if (r.stderr) console.error(r.stderr.trim());
      process.exit(1);
    }
    if (aoVivo > 0) {
      console.error(`Há ${aoVivo} sessão(ões) ao vivo. Publicar agora derruba a API por alguns segundos.`);
      console.error('Espere a mesa terminar, ou rode: npm run atualizar -- --forcar');
      process.exit(1);
    }
    console.log('Nenhuma sessão ao vivo. Enviando…');
  }

  // Envia a pasta backend (sem node_modules, dados e .env do servidor) e reconstrói os contêineres
  const empacotar = spawn('tar', ['-cf', '-', '--exclude=node_modules', '--exclude=dados', '--exclude=.env', '--exclude=data', '.'], {
    cwd: pasta,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const receber = spawn(
    'ssh',
    [...opcoesSsh, servidor, `mkdir -p ${destino} && cd ${destino} && tar -xf - && docker compose up -d --build && docker image prune -f`],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  empacotar.stdout.pipe(receber.stdin);
  receber.on('close', (codigo) => process.exit(codigo ?? 1));
}
