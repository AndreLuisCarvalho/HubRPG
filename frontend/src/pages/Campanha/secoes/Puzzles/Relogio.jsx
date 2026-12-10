import { useRef } from 'react';
import styles from './Puzzles.module.scss';

const C = 100;   // centro do desenho (viewBox 200×200)
const R = 92;

const ponto = (graus, raio) => {
  const rad = ((graus - 90) * Math.PI) / 180;
  return [C + raio * Math.cos(rad), C + raio * Math.sin(rad)];
};

const ajustar = (h) => ((h - 1 + 12) % 12) + 1;   // 0 → 12, 13 → 1

/**
 * Relógio de ponteiros: arraste o ponteiro (perto do centro = hora; longe = minuto)
 * ou use os botões. valor: { h: 1..12, m: 0..59 }; passo: de quantos em quantos minutos.
 */
export default function Relogio({ valor, onMudar, passo = 5, desativado = false }) {
  const svg = useRef(null);
  const arrasto = useRef(null);
  const { h, m } = valor ?? { h: 12, m: 0 };

  const anguloHora = (h % 12) * 30 + m * 0.5;
  const anguloMinuto = m * 6;

  function lerPonteiro(e) {
    const caixa = svg.current.getBoundingClientRect();
    const x = ((e.clientX - caixa.left) / caixa.width) * 200 - C;
    const y = ((e.clientY - caixa.top) / caixa.height) * 200 - C;
    const graus = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;
    return { graus, distancia: Math.hypot(x, y) };
  }

  function aplicar(qual, graus) {
    if (qual === 'h') {
      const novo = ajustar(Math.round(graus / 30));
      if (novo !== h) onMudar({ h: novo, m });
    } else {
      const novo = (Math.round(graus / 6 / passo) * passo) % 60;
      if (novo !== m) onMudar({ h, m: novo });
    }
  }

  function descer(e) {
    if (desativado) return;
    const { graus, distancia } = lerPonteiro(e);
    arrasto.current = distancia < R * 0.5 ? 'h' : 'm';
    e.currentTarget.setPointerCapture(e.pointerId);
    aplicar(arrasto.current, graus);
  }
  function mover(e) {
    if (arrasto.current) aplicar(arrasto.current, lerPonteiro(e).graus);
  }
  const soltar = () => { arrasto.current = null; };

  const mudarHora = (d) => onMudar({ h: ajustar(h + d), m });
  const mudarMinuto = (d) => onMudar({ h, m: ((m + d * passo) % 60 + 60) % 60 });

  const [hx, hy] = ponto(anguloHora, R * 0.5);
  const [mx, my] = ponto(anguloMinuto, R * 0.78);

  return (
    <div className={styles.relogio}>
      <svg
        ref={svg}
        viewBox="0 0 200 200"
        className={`${styles.mostrador} ${desativado ? styles.parado : ''}`}
        onPointerDown={descer}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        role="img"
        aria-label={`Relógio marcando ${h}:${String(m).padStart(2, '0')}`}
      >
        <circle cx={C} cy={C} r={R} className={styles.aro} />
        <circle cx={C} cy={C} r={R - 6} className={styles.aroInterno} />
        {Array.from({ length: 60 }, (_, i) => {
          const [x1, y1] = ponto(i * 6, R - 8);
          const [x2, y2] = ponto(i * 6, i % 5 ? R - 12 : R - 17);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={i % 5 ? styles.risco : styles.riscoHora} />;
        })}
        {Array.from({ length: 12 }, (_, i) => {
          const [x, y] = ponto((i + 1) * 30, R - 30);
          return <text key={i} x={x} y={y} className={styles.numeroRelogio}>{i + 1}</text>;
        })}
        <line x1={C} y1={C} x2={mx} y2={my} className={styles.ponteiroMinuto} />
        <line x1={C} y1={C} x2={hx} y2={hy} className={styles.ponteiroHora} />
        <circle cx={mx} cy={my} r="5" className={styles.pegaMinuto} />
        <circle cx={hx} cy={hy} r="6" className={styles.pegaHora} />
        <circle cx={C} cy={C} r="4" className={styles.eixo} />
      </svg>

      <div className={styles.controlesRelogio}>
        <div role="group" aria-label="Hora">
          <button type="button" onClick={() => mudarHora(-1)} disabled={desativado} aria-label="Hora anterior">−</button>
          <span>{h}</span>
          <button type="button" onClick={() => mudarHora(1)} disabled={desativado} aria-label="Próxima hora">+</button>
        </div>
        <b>:</b>
        <div role="group" aria-label="Minutos">
          <button type="button" onClick={() => mudarMinuto(-1)} disabled={desativado} aria-label="Menos minutos">−</button>
          <span>{String(m).padStart(2, '0')}</span>
          <button type="button" onClick={() => mudarMinuto(1)} disabled={desativado} aria-label="Mais minutos">+</button>
        </div>
      </div>
    </div>
  );
}
