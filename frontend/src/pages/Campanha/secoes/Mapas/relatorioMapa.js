import { api } from '../../../../services/api';
import { MAPA_NOVO, PAPEL_EM_BRANCO, TIPOS_PINO } from './regrasMapa';

/*
 * Relatório de um mapa ao encerrar a sessão: um retrato leve (JPEG de até 900px) de como o mapa
 * terminou, em duas versões, e a lista do que havia nele.
 * - mestre: tudo, com a névoa clarinha por cima (para ver o que ficou coberto);
 * - jogadores: só o que não é oculto, com a névoa como eles viam.
 * Os pinos ganham números; a lista do relatório usa os mesmos números.
 */

const LADO = 900;
const COR_PAPEL = '#e3d3ad';
const COR_NEVOA = '#d9c69c';

const carregarImagem = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Não foi possível abrir a imagem do mapa'));
  img.src = src;
});

async function desenhar({ imagem, mascara, usaNevoa, dados, agentes, paraJogadores, tamanho }) {
  const k = Math.min(1, LADO / Math.max(tamanho.w, tamanho.h));
  const w = Math.round(tamanho.w * k);
  const h = Math.round(tamanho.h * k);
  const tela = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = tela.getContext('2d');
  const px = (p) => ({ x: p.x * w, y: p.y * h });
  const ve = (item) => !paraJogadores || !(item.oculto || item.oculta);

  // O mapa (ou o pergaminho em branco)
  ctx.fillStyle = COR_PAPEL;
  ctx.fillRect(0, 0, w, h);
  if (imagem) ctx.drawImage(imagem, 0, 0, w, h);

  // Névoa: '' = tudo coberto, 'limpa' = nada, imagem = a máscara (o preto é o que está coberto)
  if (usaNevoa && mascara !== 'limpa') {
    const nevoa = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const n = nevoa.getContext('2d');
    n.fillStyle = COR_NEVOA;
    n.fillRect(0, 0, w, h);
    if (mascara) {
      n.globalCompositeOperation = 'destination-in';
      n.drawImage(await carregarImagem(mascara), 0, 0, w, h);
    }
    ctx.globalAlpha = paraJogadores ? 1 : 0.45;
    ctx.drawImage(nevoa, 0, 0);
    ctx.globalAlpha = 1;
  }

  // As marcas crescem com a imagem: ficam legíveis quando a miniatura aparece pequena
  const u = Math.max(1, w / 450);
  const fonte = (t) => `600 ${Math.round(t * u)}px "IBM Plex Sans", system-ui, sans-serif`;

  // Cômodos: contorno e nome
  for (const r of (dados.regioes ?? []).filter(ve)) {
    if (!r.pontos?.length) continue;
    ctx.beginPath();
    r.pontos.map(px).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.lineWidth = 2 * u;
    ctx.strokeStyle = r.cor || 'rgba(59, 42, 23, 0.85)';
    ctx.stroke();
  }

  // Rotas: tracejadas
  for (const r of (dados.rotas ?? []).filter(ve)) {
    if (!r.pontos?.length) continue;
    ctx.beginPath();
    r.pontos.map(px).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.setLineDash([8 * u, 6 * u]);
    ctx.lineWidth = 3 * u;
    ctx.strokeStyle = r.cor || '#c4202f';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Post-its: quadradinho amarelo
  (dados.notas ?? []).forEach((nota) => {
    if (!ve(nota)) return;
    const p = px(nota);
    ctx.fillStyle = nota.cor || '#f2d16b';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = u;
    ctx.fillRect(p.x - 8 * u, p.y - 8 * u, 16 * u, 16 * u);
    ctx.strokeRect(p.x - 8 * u, p.y - 8 * u, 16 * u, 16 * u);
  });

  // Pinos: círculo na cor do tipo com o número
  (dados.pinos ?? []).forEach((pino, i) => {
    if (!ve(pino)) return;
    const p = px(pino);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11 * u, 0, Math.PI * 2);
    ctx.fillStyle = (TIPOS_PINO[pino.tipo] ?? TIPOS_PINO.lugar).cor;
    ctx.fill();
    ctx.lineWidth = 2 * u;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = fonte(12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), p.x, p.y + 0.5);
  });

  // Agentes: círculo escuro com a inicial
  (dados.tokens ?? []).forEach((t) => {
    const nome = agentes[t.fichaId];
    if (!nome) return;
    const p = px(t);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#15151d';
    ctx.fill();
    ctx.lineWidth = 2 * u;
    ctx.strokeStyle = '#d9d3c4';
    ctx.stroke();
    ctx.fillStyle = '#d9d3c4';
    ctx.font = fonte(13);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nome.charAt(0).toUpperCase(), p.x, p.y + 0.5);
  });

  return tela.toDataURL('image/jpeg', 0.72);
}

/**
 * Monta o relatório de um mapa (busca a imagem e a névoa). agentes: { fichaId: nome }.
 * Devolve o corpo para api.criarRelatorioMapa (falta só o sessaoId).
 */
export async function gerarRelatorioDoMapa(mapaId, agentes) {
  const mapa = await api.buscarMapa(mapaId);
  const dados = { ...MAPA_NOVO.dados, ...mapa.dados };
  const imagem = mapa.imagem ? await carregarImagem(mapa.imagem) : null;
  const tamanho = imagem ? { w: imagem.naturalWidth, h: imagem.naturalHeight } : PAPEL_EM_BRANCO;
  const base = { imagem, mascara: mapa.nevoa ?? '', usaNevoa: Boolean(dados.usarNevoa), dados, agentes, tamanho };

  const [miniaturaMestre, miniaturaJogadores] = await Promise.all([
    desenhar({ ...base, paraJogadores: false }),
    desenhar({ ...base, paraJogadores: true }),
  ]);

  return {
    nome: mapa.nome,
    miniaturaMestre,
    miniaturaJogadores,
    dados: {
      mapaId: mapa.id,
      pinos: (dados.pinos ?? []).map((p, i) => ({
        n: i + 1, nome: p.nome, tipo: p.tipo, descricao: p.descricao ?? '', oculto: Boolean(p.oculto),
      })),
      notas: (dados.notas ?? []).map((n) => ({ texto: n.texto, oculta: Boolean(n.oculta) })),
      rotas: (dados.rotas ?? []).map((r) => ({ nome: r.nome, oculta: Boolean(r.oculta) })),
      regioes: (dados.regioes ?? []).map((r) => ({ nome: r.nome, oculta: Boolean(r.oculta) })),
      agentes: (dados.tokens ?? []).map((t) => agentes[t.fichaId]).filter(Boolean),
    },
  };
}
