import { useEffect, useRef, useState } from 'react';

const DISTANCIA = 6;      // px: com o mouse, a partir daqui vira arrasto (antes disso é clique)
const SEGURAR = 350;      // ms: no toque, segurar parado para pegar a carta (senão a tela rola)
const TREMIDA = 10;       // px: no toque, mexer mais que isso antes do tempo = rolagem, não arrasto

/**
 * Arrastar cartas (só o mestre): carta sobre carta cria um leque, carta sobre um monte entra nele,
 * carta para fora do leque aberto sai dele.
 * Cada carta/alvo marca no DOM data-alvo="item:7" | "leque:3".
 *   const arrasto = useArrastarCartas({ ativo, onSoltar(itemId, alvo, origem) });
 *   <div {...arrasto.pegar(item.id, 'mesa')} data-alvo={`item:${item.id}`}>…</div>
 * arrasto.atual = { id, origem, dx, dy, sobre } enquanto arrasta (para desenhar a carta voando).
 */
export default function useArrastarCartas({ ativo, onSoltar }) {
  const [atual, setAtual] = useState(null);
  const gesto = useRef(null);
  const soltar = useRef(onSoltar);
  soltar.current = onSoltar;

  // No toque, enquanto arrasta, a página não rola
  useEffect(() => {
    if (!atual) return undefined;
    const travar = (e) => e.preventDefault();
    document.addEventListener('touchmove', travar, { passive: false });
    return () => document.removeEventListener('touchmove', travar);
  }, [Boolean(atual)]);   // eslint-disable-line react-hooks/exhaustive-deps

  // O alvo embaixo do dedo/mouse (fora a própria carta)
  function alvoEm(x, y, id) {
    for (const el of document.elementsFromPoint(x, y)) {
      const alvo = el.closest?.('[data-alvo]')?.dataset.alvo;
      if (alvo && alvo !== `item:${id}`) return alvo;
      if (el.dataset?.barreira !== undefined) return null;   // o fundo do leque aberto: a mesa embaixo não conta
    }
    return null;
  }

  function comecar(g) {
    g.arrastando = true;
    try { g.el.setPointerCapture(g.pointerId); } catch { /* o ponteiro já saiu */ }
    setAtual({ id: g.id, origem: g.origem, dx: 0, dy: 0, sobre: null });
  }

  function terminar() {
    const g = gesto.current;
    clearTimeout(g?.espera);
    gesto.current = null;
    setAtual(null);
    return g;
  }

  function pegar(id, origem) {
    if (!ativo) return {};
    return {
      onPointerDown: (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const g = { id, origem, x0: e.clientX, y0: e.clientY, pointerId: e.pointerId, el: e.currentTarget, toque: e.pointerType !== 'mouse', arrastando: false };
        gesto.current = g;
        if (g.toque) g.espera = setTimeout(() => gesto.current === g && comecar(g), SEGURAR);
      },
      onPointerMove: (e) => {
        const g = gesto.current;
        if (!g || g.pointerId !== e.pointerId) return;
        const dx = e.clientX - g.x0;
        const dy = e.clientY - g.y0;
        if (!g.arrastando) {
          const longe = Math.hypot(dx, dy);
          if (g.toque) {
            if (longe > TREMIDA) terminar();   // é rolagem
            return;
          }
          if (longe < DISTANCIA) return;
          comecar(g);
        }
        setAtual({ id: g.id, origem: g.origem, dx, dy, sobre: alvoEm(e.clientX, e.clientY, g.id) });
      },
      onPointerUp: (e) => {
        const g = gesto.current;
        if (!g || g.pointerId !== e.pointerId) return;
        const arrastou = g.arrastando;
        const alvo = arrastou ? alvoEm(e.clientX, e.clientY, g.id) : null;
        terminar();
        if (!arrastou) return;
        // O clique que vem depois do arrasto não abre a carta
        const engolir = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
        g.el.addEventListener('click', engolir, { capture: true, once: true });
        setTimeout(() => g.el.removeEventListener('click', engolir, { capture: true }), 0);
        soltar.current?.(g.id, alvo, g.origem);
      },
      onPointerCancel: () => { if (gesto.current) terminar(); },
      onContextMenu: (e) => { if (gesto.current?.toque) e.preventDefault(); },   // segurar no celular não abre o menu
    };
  }

  return { atual, pegar };
}
