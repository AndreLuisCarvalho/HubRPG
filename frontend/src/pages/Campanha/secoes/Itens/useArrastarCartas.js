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

  // No toque, com a carta pega, a página não rola. O bloqueio fica registrado desde o início (não só
  // depois de pegar): o celular ignora um bloqueio que chega com o dedo já no meio do gesto
  useEffect(() => {
    if (!ativo) return undefined;
    const travar = (e) => { if (gesto.current?.arrastando && e.cancelable) e.preventDefault(); };
    document.addEventListener('touchmove', travar, { passive: false });
    return () => document.removeEventListener('touchmove', travar);
  }, [ativo]);

  // Saiu da tela no meio de um gesto: para de ouvir a janela
  useEffect(() => () => gesto.current?.parar?.(), []);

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
    // No celular: um toque de vibração avisa que a carta foi pega (ela também cresce um pouco)
    if (g.toque) navigator.vibrate?.(15);
    setAtual({ id: g.id, origem: g.origem, dx: 0, dy: 0, sobre: null, toque: g.toque });
  }

  function terminar() {
    const g = gesto.current;
    clearTimeout(g?.espera);
    g?.parar?.();
    gesto.current = null;
    setAtual(null);
    return g;
  }

  // Os movimentos são ouvidos na janela inteira (sem "capturar" o ponteiro na carta, para o clique
  // normal continuar abrindo a carta): um movimento rápido que sai da carta não se perde
  function mover(e) {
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
    setAtual({ id: g.id, origem: g.origem, dx, dy, sobre: alvoEm(e.clientX, e.clientY, g.id), toque: g.toque });
  }

  function largar(e) {
    const g = gesto.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const arrastou = g.arrastando;
    const alvo = arrastou ? alvoEm(e.clientX, e.clientY, g.id) : null;
    terminar();
    if (!arrastou) return;
    // O clique que vem logo depois do arrasto não abre carta nenhuma
    const engolir = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
    window.addEventListener('click', engolir, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', engolir, { capture: true }), 0);
    soltar.current?.(g.id, alvo, g.origem);
  }

  function pegar(id, origem) {
    if (!ativo) return {};
    return {
      onPointerDown: (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        if (gesto.current) terminar();
        const g = { id, origem, x0: e.clientX, y0: e.clientY, pointerId: e.pointerId, toque: e.pointerType !== 'mouse', arrastando: false };
        const cancelar = (ev) => { if (ev.pointerId === g.pointerId && gesto.current === g) terminar(); };
        window.addEventListener('pointermove', mover);
        window.addEventListener('pointerup', largar);
        window.addEventListener('pointercancel', cancelar);
        g.parar = () => {
          window.removeEventListener('pointermove', mover);
          window.removeEventListener('pointerup', largar);
          window.removeEventListener('pointercancel', cancelar);
        };
        gesto.current = g;
        if (g.toque) g.espera = setTimeout(() => gesto.current === g && comecar(g), SEGURAR);
      },
      onContextMenu: (e) => { if (gesto.current?.toque) e.preventDefault(); },   // segurar no celular não abre o menu
      onDragStart: (e) => e.preventDefault(),   // nada de "arrastar imagem/texto" do navegador: quem arrasta é a carta
    };
  }

  return { atual, pegar };
}
