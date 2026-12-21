// Publica a API no Fly, mas só se não houver sessão ao vivo (reiniciar derruba o servidor por alguns segundos).
// Uso (dentro da pasta backend):
//   npm run atualizar             → confere a sessão ao vivo e publica
//   npm run atualizar -- --forcar → publica mesmo assim (sessão esquecida ligada, ou primeira publicação)
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const pasta = path.join(import.meta.dirname, '..');
const forcar = process.argv.includes('--forcar');

/** Lê "AO_VIVO=<n>" da saída do script que roda na máquina; null se não achou */
function lerAoVivo(saida) {
  const achou = /AO_VIVO=(\d+)/.exec(saida ?? '');
  return achou ? Number(achou[1]) : null;
}

function fly(...args) {
  return spawnSync('fly', args, { cwd: pasta, encoding: 'utf8', shell: process.platform === 'win32' });
}

if (!forcar) {
  const r = fly('ssh', 'console', '-C', 'node scripts/sessoesAoVivo.js');
  const aoVivo = lerAoVivo(r.stdout);
  if (aoVivo === null) {
    console.error('Não consegui saber se há sessão ao vivo (servidor parado ou fora do ar?).');
    console.error('Se é a primeira publicação ou você tem certeza, rode: npm run atualizar -- --forcar');
    if (r.stderr) console.error(r.stderr.trim());
    process.exit(1);
  }
  if (aoVivo > 0) {
    console.error(`Há ${aoVivo} sessão(ões) ao vivo. Publicar agora derruba o servidor por alguns segundos.`);
    console.error('Espere a mesa terminar, ou rode: npm run atualizar -- --forcar');
    process.exit(1);
  }
  console.log('Nenhuma sessão ao vivo. Publicando…');
}

const publicar = spawnSync('fly', ['deploy'], { cwd: pasta, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(publicar.status ?? 1);
