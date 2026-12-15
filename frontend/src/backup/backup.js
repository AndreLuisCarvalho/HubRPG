import { api } from '../services/api';
import { carregarGoogle } from '../conta/google';

/*
 * Backup no Google Drive do dono: o navegador junta o banco (em pedaços, pela API), compacta e envia
 * para a pasta "HubRPG backups". Ficam as 3 cópias mais novas. A permissão pedida (drive.file) só
 * alcança arquivos que o próprio site criou.
 */
const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const PASTA = 'HubRPG backups';
const TIPO_PASTA = 'application/vnd.google-apps.folder';
export const COPIAS = 3;

/** Carrega o Google antes do clique; devolve a função que pede o acesso (chame direto no clique) */
export async function prepararDrive(email) {
  const [{ googleClientId }] = await Promise.all([api.configDoLogin(), carregarGoogle()]);
  if (!googleClientId) throw new Error('O login do Google não está configurado no servidor');
  return () => new Promise((ok, falha) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: ESCOPO,
      login_hint: email,
      callback: (r) => (r.access_token && window.google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)
        ? ok(r.access_token)
        : falha(new Error('O acesso ao Drive não foi liberado'))),
      error_callback: () => falha(new Error('A janela do Google foi fechada ou bloqueada')),
    }).requestAccessToken();
  });
}

async function drive(token, url, opcoes = {}) {
  const r = await fetch(url, { ...opcoes, headers: { Authorization: `Bearer ${token}`, ...opcoes.headers } });
  if (!r.ok) {
    const erro = await r.json().catch(() => ({}));
    throw new Error(`Google Drive: ${erro.error?.message ?? r.status}`);
  }
  return r;
}

const listar = async (token, q) => (await (await drive(
  token, `${DRIVE}?${new URLSearchParams({ q, orderBy: 'createdTime desc', fields: 'files(id,name)', pageSize: '100' })}`,
)).json()).files;

async function pasta(token) {
  const [existente] = await listar(token, `mimeType = '${TIPO_PASTA}' and name = '${PASTA}' and trashed = false`);
  if (existente) return existente.id;
  const r = await drive(token, DRIVE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: PASTA, mimeType: TIPO_PASTA }),
  });
  return (await r.json()).id;
}

/** O banco inteiro como um objeto: { formato, esquema, criado, tabelas: { nome: [linhas] } } */
export async function montarBackup(onProgresso = () => {}) {
  const indice = await api.backupIndice();
  const total = indice.tabelas.reduce((n, t) => n + t.linhas, 0);
  const tabelas = {};
  let feitas = 0;
  for (const { nome } of indice.tabelas) {
    const linhas = [];
    let depois = 0;
    for (;;) {
      const pagina = await api.backupLinhas(nome, depois);
      for (const { _rowid: rowid, _grandes: grandes, ...linha } of pagina.linhas) {
        for (const [coluna, tamanho] of Object.entries(grandes ?? {})) {
          const pedacos = [];
          for (let i = 0; i < tamanho; i += indice.pedaco) pedacos.push((await api.backupPedaco(nome, rowid, coluna, i)).pedaco);
          linha[coluna] = pedacos.join('');
        }
        linhas.push(linha);
        depois = rowid;
        feitas += 1;
      }
      onProgresso(`Copiando o banco… ${total ? Math.min(100, Math.round((feitas / total) * 100)) : 100}%`);
      if (pagina.fim || !pagina.linhas.length) break;
    }
    tabelas[nome] = linhas;
  }
  return { formato: indice.formato, esquema: indice.esquema, criado: new Date().toISOString(), tabelas };
}

const compactar = (objeto) => new Response(
  new Blob([JSON.stringify(objeto)]).stream().pipeThrough(new CompressionStream('gzip')),
).blob();

/** As cópias guardadas no Drive, da mais nova para a mais antiga */
export async function listarCopias(token) {
  const destino = await pasta(token);
  return listar(token, `'${destino}' in parents and name contains 'hubrpg-' and trashed = false`);
}

export const baixarCopia = (token, id) => drive(token, `${DRIVE}/${id}?alt=media`);

/** Junta, envia e só então apaga as cópias que passaram de 3. Devolve { nome, tamanho } */
export async function fazerBackup(token, onProgresso = () => {}) {
  const arquivo = await compactar(await montarBackup(onProgresso));
  onProgresso('Enviando para o Google Drive…');
  const destino = await pasta(token);
  const nome = `hubrpg-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json.gz`;

  // Envio "retomável": o Drive dá um endereço e o arquivo vai para ele (aguenta arquivos grandes)
  const inicio = await drive(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'application/gzip' },
    body: JSON.stringify({ name: nome, parents: [destino] }),
  });
  const enviado = await (await drive(token, inicio.headers.get('Location'), { method: 'PUT', body: arquivo })).json();

  // O novo já está lá: agora sim saem os antigos (se a limpeza falhar, o backup continua valendo)
  try {
    const copias = await listarCopias(token);
    for (const velha of copias.filter((c) => c.id !== enviado.id).slice(COPIAS - 1)) {
      await drive(token, `${DRIVE}/${velha.id}`, { method: 'DELETE' });
    }
  } catch (erro) {
    console.warn('Backup: não foi possível apagar as cópias antigas', erro.message);
  }
  // Avisa o site (a Central do dono mostra se o backup está em dia); se falhar, o backup continua valendo
  try { await api.backupFeito(); } catch { /* sem aviso */ }
  return { nome, tamanho: arquivo.size };
}
