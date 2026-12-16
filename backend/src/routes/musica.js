import { Router } from 'express';
import { db } from '../db.js';
import { ehMestre } from '../permissoes.js';

/*
 * Música ambiente (Spotify). O app não toca música por conta própria: guarda o que o mestre quer ouvir
 * e cada aparelho com Spotify Premium conectado toca no seu próprio player.
 *  - lista: as playlists que o mestre guardou para a campanha (só ele vê)
 *  - atual: o que toca agora para todos { uri, estado: 'tocando' | 'pausado' | 'parado', versao, pulo }
 *    "versao" muda a cada nova música/estado; "pulo" é um contador de próxima/anterior ({ n, dir }).
 * Um por campanha, em "dados" (JSON). O aviso em tempo real é automático (tabela "musica").
 */
const router = Router({ caseSensitive: true });

const URI = /^spotify:(playlist|album|track|artist|show|episode):[A-Za-z0-9]{22}$/;
const ESTADOS = ['tocando', 'pausado', 'parado'];
const LIMITE_LISTA = 60;

/** Aceita "https://open.spotify.com/playlist/ID?si=..." ou "spotify:playlist:ID" e devolve o spotify:… (ou null) */
export function uriDoSpotify(entrada) {
  const texto = String(entrada ?? '').trim();
  if (URI.test(texto)) return texto;
  const m = texto.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]{22})(?:[/?#].*)?$/);
  return m ? `spotify:${m[1]}:${m[2]}` : null;
}

const VAZIO = { uri: null, estado: 'parado', versao: 0, pulo: { n: 0, dir: 'proxima' } };

async function ler(campanhaId) {
  const linha = await db.get('SELECT dados FROM musica_campanha WHERE campanha_id = ?', campanhaId);
  let d = {};
  try { d = JSON.parse(linha?.dados || '{}'); } catch { d = {}; }
  return { lista: Array.isArray(d.lista) ? d.lista : [], atual: { ...VAZIO, ...(d.atual ?? {}) } };
}

router.get('/campanhas/:id/musica', async (req, res) => {
  const { lista, atual } = await ler(Number(req.params.id));
  res.json(ehMestre(req) ? { lista, atual } : { atual });
});

router.put('/campanhas/:id/musica', async (req, res) => {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre controla a música' });
  const campanhaId = Number(req.params.id);
  const antes = await ler(campanhaId);
  const novo = { lista: antes.lista, atual: { ...antes.atual } };

  if (req.body?.lista !== undefined) {
    if (!Array.isArray(req.body.lista) || req.body.lista.length > LIMITE_LISTA) return res.status(400).json({ erro: 'Lista inválida' });
    const lista = [];
    for (const item of req.body.lista) {
      const bruto = item?.link ?? item?.uri;
      const uri = uriDoSpotify(bruto);
      if (!uri) return res.status(400).json({ erro: `Link do Spotify inválido: ${String(bruto ?? '').slice(0, 60)}` });
      lista.push({
        id: String(item.id ?? '').slice(0, 20) || Math.random().toString(36).slice(2, 10),
        nome: String(item.nome ?? '').trim().slice(0, 60) || 'Sem nome',
        uri,
      });
    }
    novo.lista = lista;
  }

  const a = req.body?.atual;
  if (a && typeof a === 'object') {
    if (a.uri !== undefined) {
      const uri = a.uri === null ? null : uriDoSpotify(a.uri);
      if (a.uri !== null && !uri) return res.status(400).json({ erro: 'Link do Spotify inválido' });
      novo.atual.uri = uri;
    }
    if (a.estado !== undefined) {
      if (!ESTADOS.includes(a.estado)) return res.status(400).json({ erro: 'Estado inválido' });
      novo.atual.estado = a.estado;
    }
    if (a.pulo === 'proxima' || a.pulo === 'anterior') novo.atual.pulo = { n: (antes.atual.pulo?.n ?? 0) + 1, dir: a.pulo };
    novo.atual.versao = (antes.atual.versao ?? 0) + 1;
  }

  await db.run(
    `INSERT INTO musica_campanha (campanha_id, dados) VALUES (?, ?)
     ON CONFLICT(campanha_id) DO UPDATE SET dados = excluded.dados`,
    campanhaId, JSON.stringify(novo),
  );
  res.json(novo);
});

export default router;
