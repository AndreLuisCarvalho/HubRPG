import { useEffect, useRef, useState } from 'react';

/*
 * Chacoalhar o aparelho para rolar. Mede a aceleração (devicemotion) e dispara quando há uns
 * movimentos fortes e rápidos em sequência; depois espera um pouco para não rolar duas vezes.
 * No iPhone o sistema pede permissão com um toque: "pedirPermissao" faz isso.
 * Devolve { suportado, liberado, pedirPermissao }. Em computador (sem sensor) fica suportado=false.
 */
const FORCA = 18;          // m/s² acima da gravidade que contam como "chacoalhada"
const BATIDAS = 3;         // quantas chacoalhadas seguidas
const JANELA = 900;        // ms para juntar as batidas
const ESPERA = 1500;       // ms de descanso depois de disparar

export function useChacoalhar(aoChacoalhar, ativo = true) {
  const suportado = typeof window !== 'undefined' && 'DeviceMotionEvent' in window && window.matchMedia?.('(pointer: coarse)').matches;
  const precisaPermissao = suportado && typeof window.DeviceMotionEvent.requestPermission === 'function';
  const [liberado, setLiberado] = useState(!precisaPermissao);
  const funcao = useRef(aoChacoalhar);
  funcao.current = aoChacoalhar;

  useEffect(() => {
    if (!suportado || !ativo || !liberado) return undefined;
    let batidas = [];
    let descanso = 0;
    const aoMover = (e) => {
      const a = e.acceleration ?? e.accelerationIncludingGravity;
      if (!a) return;
      const forca = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) - (e.acceleration ? 0 : 9.8);
      const agora = Date.now();
      if (forca < FORCA || agora < descanso) return;
      batidas = [...batidas.filter((t) => agora - t < JANELA), agora];
      if (batidas.length >= BATIDAS) {
        batidas = [];
        descanso = agora + ESPERA;
        funcao.current?.();
      }
    };
    window.addEventListener('devicemotion', aoMover);
    return () => window.removeEventListener('devicemotion', aoMover);
  }, [suportado, ativo, liberado]);

  async function pedirPermissao() {
    try {
      const r = await window.DeviceMotionEvent.requestPermission();
      setLiberado(r === 'granted');
    } catch {
      setLiberado(false);
    }
  }

  return { suportado, liberado, pedirPermissao: precisaPermissao ? pedirPermissao : null };
}
