import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../../../services/api';
import { ouvirCampanha } from '../../../../services/tempoReal';

/*
 * Mapa ao vivo (nada é salvo, só repassado pelo Ably):
 * - arrastos: tokens que alguém está arrastando agora → { fichaId: { x, y } } (somem 1,5 s depois
 *   do último movimento; a posição final chega quando o token é salvo)
 * - camera: a vista do mestre { cx, cy, zoom } (a última que chegou)
 * Envio: no máximo um pedido por vez; o que juntar enquanto um vai, vira um só (sempre o mais novo).
 */
const VALIDADE_ARRASTO = 1500;
const INTERVALO = { arrasto: 70, camera: 120 };

export default function useMapaAoVivo(campanhaId, mapaId) {
  const [arrastos, setArrastos] = useState({});
  const [camera, setCamera] = useState(null);
  const mapaRef = useRef(mapaId);
  const relogios = useRef({});
  const fila = useRef({});        // tipo → corpo mais novo esperando
  const enviando = useRef({});    // tipo → true enquanto um pedido vai

  useEffect(() => {
    mapaRef.current = mapaId;
    setArrastos({});
    setCamera(null);
  }, [mapaId]);

  /* ---------- Receber ---------- */
  useEffect(() => {
    if (!campanhaId) return undefined;
    const parar = ouvirCampanha(campanhaId, (e) => {
      if (e.tabela !== 'mapa-ao-vivo' || e.id !== mapaRef.current) return;
      if (e.tipo === 'camera') setCamera({ cx: e.cx, cy: e.cy, zoom: e.zoom });
      if (e.tipo === 'arrasto') {
        setArrastos((a) => ({ ...a, [e.fichaId]: { x: e.x, y: e.y } }));
        clearTimeout(relogios.current[e.fichaId]);
        relogios.current[e.fichaId] = setTimeout(() => {
          setArrastos((a) => {
            const { [e.fichaId]: _fora, ...resto } = a;
            return resto;
          });
        }, VALIDADE_ARRASTO);
      }
    });
    return () => {
      parar();
      Object.values(relogios.current).forEach(clearTimeout);
    };
  }, [campanhaId]);

  /* ---------- Enviar ---------- */
  const bombear = useCallback(async (tipo) => {
    if (enviando.current[tipo]) return;
    enviando.current[tipo] = true;
    while (fila.current[tipo]) {
      const corpo = fila.current[tipo];
      fila.current[tipo] = null;
      await api.mapaAoVivo(campanhaId, corpo).catch(() => {});
      await new Promise((r) => { setTimeout(r, INTERVALO[tipo]); });
    }
    enviando.current[tipo] = false;
  }, [campanhaId]);

  const enviar = useCallback((tipo, corpo) => {
    if (!mapaRef.current) return;
    fila.current[tipo] = { mapaId: mapaRef.current, tipo, ...corpo };
    bombear(tipo);
  }, [bombear]);

  const enviarArrasto = useCallback((fichaId, pos) => enviar('arrasto', { fichaId, x: pos.x, y: pos.y }), [enviar]);
  const enviarCamera = useCallback((cam) => enviar('camera', cam), [enviar]);

  return { arrastos, camera, enviarArrasto, enviarCamera };
}
