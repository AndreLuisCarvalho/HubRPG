import sharp from 'sharp';
import { TIPOS_DE_IMAGEM } from './imagens.js';

/*
 * Névoa "queimada" na imagem dos jogadores: o que está coberto sai escuro de verdade, na própria
 * imagem. Antes, o jogador recebia o mapa inteiro e a névoa era só desenhada por cima no navegador
 * (dava para ver tudo pelas ferramentas do navegador).
 *
 * A máscara da névoa (PNG, lado maior ~900 px) é opaca onde está coberto e transparente onde foi
 * revelado: '' = tudo coberto · 'limpa' = tudo revelado. A tela dos jogadores continua desenhando a
 * névoa bonita por cima; embaixo dela já não há nada.
 */
const COR_COBERTA = { r: 18, g: 15, b: 12 };
// A borda do pincel é suave: um cinza de 1/3 já conta como coberto (não sobra contorno legível)
const REFORCO = 3;

const buffer = (dataUrl) => {
  const partes = TIPOS_DE_IMAGEM.exec(dataUrl ?? '') ?? /^data:image\/png;base64,(.*)$/s.exec(dataUrl ?? '');
  return partes ? Buffer.from(partes.at(-1), 'base64') : null;
};
const paraDataUrl = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;

/** O mapa precisa da cópia dos jogadores? (com névoa, imagem e nem tudo revelado) */
export const precisaQueimar = (dados, imagem, nevoa) => Boolean(dados?.usarNevoa && imagem && nevoa !== 'limpa');

export async function larguraDaImagem(imagem) {
  const original = buffer(imagem);
  return original ? (await sharp(original).metadata()).width : 0;
}

const LADO_DA_MASCARA = 900;   // mesmo lado maior que a tela usa para a máscara
const PARTE_CHEIA = 0.7;       // até 70% do raio fica limpo; dali até a borda a névoa volta aos poucos

/**
 * A luz dos agentes limpa a névoa por onde passa (e fica limpa). luzes: [{ x, y, r }] com x/y em
 * fração do mapa e r em fração da LARGURA. Devolve a nova máscara (PNG em data URL) ou null se nada
 * mudou (já estava tudo revelado, ou a luz caiu onde já era claro).
 */
export async function revelarComLuzes(imagem, nevoa, luzes) {
  if (nevoa === 'limpa' || !luzes.length) return null;
  const original = buffer(imagem);
  if (!original) return null;

  let w;
  let h;
  let alfa;
  const mascara = nevoa ? buffer(nevoa) : null;
  if (mascara) {
    const lida = await sharp(mascara).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    ({ width: w, height: h } = lida.info);
    alfa = Buffer.alloc(w * h);
    for (let i = 0; i < w * h; i += 1) alfa[i] = lida.data[i * 4 + 3];
  } else {
    // Tudo coberto: a máscara nasce do tamanho do mapa (lado maior = 900)
    const meta = await sharp(original).metadata();
    const fator = Math.min(1, LADO_DA_MASCARA / Math.max(meta.width, meta.height));
    w = Math.max(1, Math.round(meta.width * fator));
    h = Math.max(1, Math.round(meta.height * fator));
    alfa = Buffer.alloc(w * h, 255);
  }

  let mudou = false;
  for (const l of luzes) {
    const cx = l.x * w;
    const cy = l.y * h;
    const r = l.r * w;
    if (!(r > 0)) continue;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d >= 1) continue;
        const cobre = d <= PARTE_CHEIA ? 0 : Math.round(255 * ((d - PARTE_CHEIA) / (1 - PARTE_CHEIA)));
        const i = y * w + x;
        if (cobre < alfa[i]) { alfa[i] = cobre; mudou = true; }
      }
    }
  }
  if (!mudou) return null;

  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i += 1) rgba[i * 4 + 3] = alfa[i];
  const png = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** A imagem dos jogadores: o mapa com o coberto escurecido (data URL JPEG, mesmo tamanho do original) */
export async function queimarNevoa(imagem, nevoa) {
  const original = buffer(imagem);
  if (!original) return '';
  const { width, height } = await sharp(original).metadata();
  const coberta = sharp({ create: { width, height, channels: 3, background: COR_COBERTA } });

  const mascara = nevoa ? buffer(nevoa) : null;
  if (!mascara) return paraDataUrl(await coberta.jpeg({ quality: 70 }).toBuffer());   // tudo coberto

  const alfa = await sharp(mascara)
    .ensureAlpha()
    .extractChannel(3)
    .resize(width, height, { fit: 'fill' })
    .linear(REFORCO, 0)
    .raw()
    .toBuffer();
  const camada = await coberta.joinChannel(alfa, { raw: { width, height, channels: 1 } }).png().toBuffer();
  const pronta = await sharp(original).composite([{ input: camada }]).flatten({ background: COR_COBERTA }).jpeg({ quality: 82 }).toBuffer();
  return paraDataUrl(pronta);
}
