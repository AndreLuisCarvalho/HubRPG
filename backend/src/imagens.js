/*
 * Imagens enviadas pelo site (data URL em base64). Só PNG, JPEG, WebP e GIF: o SVG fica de fora
 * porque pode levar <script>, que rodaria no endereço da API quando a imagem é aberta pelo link.
 */
export const TIPOS_DE_IMAGEM = /^data:(image\/(?:png|jpe?g|webp|gif));base64,(.*)$/is;

/** É um data URL de imagem num dos tipos aceitos? */
export const ehImagemSegura = (texto) => typeof texto === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(texto);

export const ERRO_IMAGEM = 'Envie uma imagem PNG, JPG, WebP ou GIF';

/** Responde com a imagem guardada (links /api/fotos e /api/capas), sem deixar o navegador interpretar outra coisa */
export function enviarImagem(res, dataUrl) {
  const partes = TIPOS_DE_IMAGEM.exec(dataUrl ?? '');
  if (!partes) return res.status(404).end();
  res.set({
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  return res.type(partes[1]).send(Buffer.from(partes[2], 'base64'));
}
