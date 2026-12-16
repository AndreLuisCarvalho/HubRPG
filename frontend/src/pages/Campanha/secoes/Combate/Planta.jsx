import { useRef, useState } from 'react';
import { DIRECOES, campoDeVisao, chave, ehParede } from './ruido';
import styles from './Planta.module.scss';

const CASA = 40;
const FERRAMENTAS = [
  { id: 'parede', rotulo: 'Parede' },
  { id: 'porta', rotulo: 'Porta' },
  { id: 'esconderijo', rotulo: 'Esconderijo' },
  { id: 'apagar', rotulo: 'Apagar' },
];
const CAMPO = { parede: 'paredes', porta: 'portas', esconderijo: 'esconderijos' };

/**
 * A planta vista de cima: o mestre pinta paredes, portas e esconderijos e move as fichas; o jogador anda
 * pelas casas em destaque (alcance) quando escolhe Mover.
 * alcance: Map de chave -> passos, ou null. onCelula(x, y): toque numa casa em destaque.
 */
export default function Planta({ isca, mapa, participantes, mestre, selecionado, alcance, caido = () => false, onCelula, onMapa, onMoverFicha, onGirar, onEscolher }) {
  const svg = useRef(null);
  const [ferramenta, setFerramenta] = useState(null);
  const [pintando, setPintando] = useState(false);
  const [carregando, setCarregando] = useState(null);   // ficha sendo arrastada

  const casaDe = (e) => {
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    const x = Math.floor(p.x / CASA);
    const y = Math.floor(p.y / CASA);
    return x >= 0 && y >= 0 && x < mapa.l && y < mapa.a ? { x, y } : null;
  };

  // Pinta a casa e, num arrasto rápido, as que ficaram entre a anterior e esta (uma linha reta)
  const ultima = useRef(null);
  function pintar(c) {
    if (!c || !ferramenta) return;
    const de = ultima.current ?? c;
    const passos = Math.max(Math.abs(c.x - de.x), Math.abs(c.y - de.y), 1);
    const novo = { paredes: [...mapa.paredes], portas: [...mapa.portas], esconderijos: [...mapa.esconderijos] };
    for (let i = 1; i <= passos; i++) {
      const k = chave(Math.round(de.x + ((c.x - de.x) * i) / passos), Math.round(de.y + ((c.y - de.y) * i) / passos));
      for (const campo of Object.values(CAMPO)) novo[campo] = novo[campo].filter((v) => v !== k);
      if (ferramenta !== 'apagar') novo[CAMPO[ferramenta]].push(k);
    }
    ultima.current = c;
    onMapa({ ...mapa, ...novo });
  }

  function descer(e) {
    const c = casaDe(e);
    if (!c) return;
    if (mestre && ferramenta) { ultima.current = null; setPintando(true); pintar(c); return; }
    if (alcance?.has(chave(c.x, c.y))) onCelula(c.x, c.y);
    else if (mestre && selecionado) onMoverFicha(selecionado, c.x, c.y);
  }
  const mexer = (e) => { if (pintando) pintar(casaDe(e)); };
  function soltar(e) {
    setPintando(false);
    if (carregando) {
      const c = casaDe(e);
      const livre = c && !ehParede(mapa, c.x, c.y);
      if (c && livre && (mestre || alcance?.has(chave(c.x, c.y)))) {
        if (mestre) onMoverFicha(carregando, c.x, c.y);
        else onCelula(c.x, c.y);
      }
      setCarregando(null);
    }
  }

  const fichas = participantes.filter((p) => p.pos && (mestre || !p.oculto));
  // O campo de visão de cada guarda de pé
  const guardas = !mestre ? [] : fichas.filter((p) => p.lado === 'ameacas' && p.olhar != null && !caido(p));
  const escolhida = fichas.find((p) => p.id === selecionado);
  const podeArrastar = (p) => (mestre && !ferramenta) || (!mestre && alcance && p.id === selecionado);

  return (
    <div className={styles.planta}>
      {mestre && (
        <div className={styles.ferramentas} role="toolbar" aria-label="Editar a planta">
          {FERRAMENTAS.map((f) => (
            <button key={f.id} type="button" aria-pressed={ferramenta === f.id} onClick={() => setFerramenta(ferramenta === f.id ? null : f.id)}>{f.rotulo}</button>
          ))}
        </div>
      )}
      <svg
        ref={svg}
        className={styles.quadro}
        viewBox={`0 0 ${mapa.l * CASA} ${mapa.a * CASA}`}
        onPointerDown={descer}
        onPointerMove={mexer}
        onPointerUp={soltar}
        onPointerLeave={() => setPintando(false)}
        role="application"
        aria-label="Planta do local"
      >
        <rect className={styles.chao} width={mapa.l * CASA} height={mapa.a * CASA} />
        {Array.from({ length: mapa.l * mapa.a }, (_, i) => {
          const x = i % mapa.l;
          const y = Math.floor(i / mapa.l);
          const k = chave(x, y);
          return <rect key={k} x={x * CASA} y={y * CASA} width={CASA} height={CASA} className={styles.casa} data-alcance={alcance?.has(k) || undefined} />;
        })}
        {mapa.esconderijos.map((k) => { const [x, y] = k.split(',').map(Number); return <rect key={k} x={x * CASA + 6} y={y * CASA + 6} width={CASA - 12} height={CASA - 12} className={styles.esconderijo} rx="3" />; })}
        {mapa.portas.map((k) => { const [x, y] = k.split(',').map(Number); return <rect key={k} x={x * CASA + 4} y={y * CASA + 14} width={CASA - 8} height={12} className={styles.porta} />; })}
        {mapa.paredes.map((k) => { const [x, y] = k.split(',').map(Number); return <rect key={k} x={x * CASA} y={y * CASA} width={CASA} height={CASA} className={styles.parede} />; })}
        {isca && (
          <g transform={`translate(${isca.x * CASA + CASA / 2} ${isca.y * CASA + CASA / 2})`} className={styles.isca}>
            <circle r={CASA / 2 - 6} />
            <circle r={CASA / 2 - 14} />
          </g>
        )}
        {guardas.map((g) => [...campoDeVisao(mapa, g.pos, g.olhar)].map((k) => {
          const [x, y] = k.split(',').map(Number);
          return <rect key={`${g.id}-${k}`} x={x * CASA} y={y * CASA} width={CASA} height={CASA} className={styles.cone} />;
        }))}
        {fichas.map((p) => (
          <g
            key={p.id}
            transform={`translate(${p.pos.x * CASA + CASA / 2} ${p.pos.y * CASA + CASA / 2})`}
            className={styles.ficha}
            data-lado={p.lado}
            data-selecionada={selecionado === p.id || undefined}
            data-escondido={p.escondido != null || undefined}
            data-caido={caido(p) || undefined}
            onPointerDown={(e) => {
              if (ferramenta) return;
              e.stopPropagation();
              onEscolher?.(p);
              if (podeArrastar(p)) setCarregando(p.id);
            }}
          >
            <circle r={CASA / 2 - 4} />
            {mestre && p.lado === 'ameacas' && p.olhar != null && DIRECOES[p.olhar] && (
              <line className={styles.mira} x2={DIRECOES[p.olhar][0] * (CASA / 2 - 2)} y2={DIRECOES[p.olhar][1] * (CASA / 2 - 2)} />
            )}
            <text textAnchor="middle" dy=".35em">{caido(p) ? '×' : (p.ver?.nome ?? '?').charAt(0).toUpperCase()}</text>
            <title>{p.ver?.nome}</title>
          </g>
        ))}
        {mestre && !ferramenta && escolhida?.lado === 'ameacas' && DIRECOES.map(([dx, dy], i) => (
          <polygon
            key={i}
            className={styles.seta}
            data-atual={escolhida.olhar === i || undefined}
            points="-6,-6 6,0 -6,6"
            transform={`translate(${escolhida.pos.x * CASA + CASA / 2 + dx * CASA * 0.78} ${escolhida.pos.y * CASA + CASA / 2 + dy * CASA * 0.78}) rotate(${i * 45})`}
            onPointerDown={(e) => { e.stopPropagation(); onGirar(escolhida.id, i); }}
          />
        ))}
      </svg>
    </div>
  );
}
