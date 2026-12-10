import { useEffect, useRef } from 'react';
import { LETRAS, rodasDe, tamanhoDaRoda } from './puzzle';
import styles from './Puzzles.module.scss';

const PASSO_ARRASTO = 26;   // px de arrasto por posição

function Seta({ cima }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points={cima ? '4,10 8,6 12,10' : '4,6 8,10 12,6'} />
    </svg>
  );
}

// O que aparece numa posição da rodinha: número, letra, ou o símbolo (imagem e/ou texto)
function Face({ cadeado, i }) {
  if (cadeado.conjunto === 'letras') return LETRAS[i];
  if (cadeado.conjunto === 'simbolos') {
    const s = cadeado.simbolos?.[i];
    if (!s) return '?';
    return (
      <span className={styles.simbolo}>
        {s.imagem && <img src={s.imagem} alt="" />}
        {s.texto && <span>{s.texto}</span>}
      </span>
    );
  }
  return i;
}

function Roda({ cadeado, indice, valor, tamanho, onMudar, desativado }) {
  const ref = useRef(null);
  const arrasto = useRef(null);
  const girar = (passos) => onMudar(((valor + passos) % tamanho + tamanho) % tamanho);
  const girarRef = useRef(girar);
  useEffect(() => { girarRef.current = girar; });

  // Rodinha do mouse gira (sem rolar a página): precisa do ouvinte "não passivo"
  useEffect(() => {
    const el = ref.current;
    if (!el || desativado) return undefined;
    const rolar = (e) => { e.preventDefault(); girarRef.current(e.deltaY > 0 ? 1 : -1); };
    el.addEventListener('wheel', rolar, { passive: false });
    return () => el.removeEventListener('wheel', rolar);
  }, [desativado]);

  function teclar(e) {
    if (e.key === 'ArrowUp') { e.preventDefault(); girar(-1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); girar(1); }
  }

  // Arrastar para cima/baixo gira (celular)
  function descer(e) {
    if (desativado) return;
    arrasto.current = { y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function mover(e) {
    if (!arrasto.current) return;
    const passos = Math.trunc((arrasto.current.y - e.clientY) / PASSO_ARRASTO);
    if (passos) {
      girar(passos);
      arrasto.current.y -= passos * PASSO_ARRASTO;
    }
  }
  const soltar = () => { arrasto.current = null; };

  const em = (d) => ((valor + d) % tamanho + tamanho) % tamanho;

  return (
    <div className={styles.roda}>
      <button type="button" className={styles.setaRoda} onClick={() => girar(-1)} disabled={desativado} aria-label={`Rodinha ${indice + 1}: anterior`}>
        <Seta cima />
      </button>
      <div
        ref={ref}
        className={styles.janelaRoda}
        role="spinbutton"
        tabIndex={desativado ? -1 : 0}
        aria-label={`Rodinha ${indice + 1}`}
        aria-valuenow={valor}
        aria-valuetext={cadeado.conjunto === 'simbolos' ? cadeado.simbolos?.[valor]?.texto : undefined}
        onKeyDown={teclar}
        onPointerDown={descer}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
      >
        <span className={styles.vizinho}><Face cadeado={cadeado} i={em(-1)} /></span>
        <span className={styles.atual} key={valor}><Face cadeado={cadeado} i={valor} /></span>
        <span className={styles.vizinho}><Face cadeado={cadeado} i={em(1)} /></span>
      </div>
      <button type="button" className={styles.setaRoda} onClick={() => girar(1)} disabled={desativado} aria-label={`Rodinha ${indice + 1}: próxima`}>
        <Seta />
      </button>
    </div>
  );
}

/**
 * Cadeado de rodinhas: setas, rodinha do mouse, teclado (↑/↓) ou arrastar para girar.
 * valor: a posição de cada rodinha ([2, 3, 5, 5]).
 */
export default function Cadeado({ cadeado, valor, onMudar, desativado = false }) {
  const rodas = rodasDe(cadeado);
  const tamanho = tamanhoDaRoda(cadeado);
  const posicoes = Array.from({ length: rodas }, (_, i) => Math.min(tamanho - 1, valor?.[i] ?? 0));

  return (
    <div className={`${styles.cadeado} ${cadeado.conjunto === 'simbolos' ? styles.deSimbolos : ''}`} style={{ '--n': rodas }}>
      <svg className={styles.arco} viewBox="0 0 100 50" aria-hidden="true">
        <path d="M18 50V30a32 28 0 0 1 64 0v20" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <div className={styles.corpoCadeado}>
        {posicoes.map((v, i) => (
          <Roda
            key={i}
            cadeado={cadeado}
            indice={i}
            valor={v}
            tamanho={tamanho}
            desativado={desativado}
            onMudar={(novo) => onMudar(posicoes.map((p, j) => (j === i ? novo : p)))}
          />
        ))}
      </div>
    </div>
  );
}
