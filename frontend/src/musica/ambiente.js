import { useSyncExternalStore } from 'react';

/*
 * Estado da música ambiente do site, dividido entre dois pedaços da tela:
 *  - o "motor" (components/FitaAmbiente, sempre no ar) que toca no player do YouTube;
 *  - a linha da fita na aba Música (pages/Campanha/MusicaAmbiente) que mostra e controla.
 */
const CHAVE_PARADA = 'hubrpg:ambiente-parada';   // 1 = a pessoa parou a fita neste aparelho
const CHAVE_VOLUME = 'hubrpg:ambiente-volume';

const volumeGuardado = () => {
  const v = Number(localStorage.getItem(CHAVE_VOLUME));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 1) : 0.4;
};

let estado = {
  fita: null,        // { uri, nome } ou null (o dono não escolheu)
  parada: localStorage.getItem(CHAVE_PARADA) === '1',
  tocando: false,    // o som está saindo agora
  radio: false,      // o rádio da mesa está no ar (a fita se cala)
  volume: volumeGuardado(),
  liberado: false,   // já houve um toque na página (o navegador só libera o som depois)
  erro: '',
};
const ouvintes = new Set();

export const estadoAmbiente = () => estado;
export function mudarAmbiente(parcial) {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((f) => f());
}
export const useAmbiente = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, estadoAmbiente);

/** Parar/tocar neste aparelho (o aparelho lembra) */
export function alternarAmbiente() {
  // Ainda sem toque na página ou parada: toca. Senão: para
  const parada = estado.liberado && !estado.parada;
  localStorage.setItem(CHAVE_PARADA, parada ? '1' : '0');
  mudarAmbiente({ parada, liberado: true });
}
export function volumeDoAmbiente(v) {
  localStorage.setItem(CHAVE_VOLUME, String(v));
  mudarAmbiente({ volume: v });
}
