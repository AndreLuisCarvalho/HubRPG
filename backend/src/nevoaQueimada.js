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
