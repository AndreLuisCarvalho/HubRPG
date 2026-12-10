import { useEffect, useRef, useState } from 'react';
import { useRolagem } from '../../../../../components/Dados/rolagem';
import { ATRIBUTOS, ATRIBUTO_MAX, ATRIBUTO_MIN, ESTAGIOS, NEX } from '../../../modelo';
import { formulaDoAtributo, pedidoAtributo } from '../../../rolagens';
import styles from './CirculoAtributos.module.scss';

// Sentido horário a partir do topo, como na ficha oficial
const ORDEM = ['agi', 'int', 'vig', 'pre', 'for'];
const RAIO = 35; // distância do centro, em % do quadro

function ponto(indice, raio = RAIO) {
  const angulo = ((-90 + indice * 72) * Math.PI) / 180;
  return { x: 50 + raio * Math.cos(angulo), y: 50 + raio * Math.sin(angulo) };
}

// Estrela: liga as pontas pulando uma (0 → 2 → 4 → 1 → 3)
const ESTRELA = [0, 2, 4, 1, 3].map((i) => {
  const { x, y } = ponto(i);
  return `${x},${y}`;
}).join(' ');

// Anel do NEX dentro do núcleo
const RAIO_NEX = 44;
const VOLTA_NEX = 2 * Math.PI * RAIO_NEX;

// estagio (sobrevivente): o núcleo mostra o estágio (1–5) no lugar do NEX
export default function CirculoAtributos({ atributos = {}, feridos = {}, onAlterar, nex = 5, onAlterarNex, estagio, onAlterarEstagio }) {
  const [editando, setEditando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);   // grade de NEX/estágio aberta
  const { rolar } = useRolagem();

  function alterar(id, delta) {
    const novo = Math.min(Math.max((atributos[id] ?? 0) + delta, ATRIBUTO_MIN), ATRIBUTO_MAX);
    if (novo !== atributos[id]) onAlterar({ ...atributos, [id]: novo });
  }

  return (
    <div className={`${styles.circulo} ${editando ? styles.editando : ''}`}>
      <div className={styles.palco}>
        <svg className={styles.desenho} viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="48" className={styles.anelExterno} />
          <circle cx="50" cy="50" r={RAIO} className={styles.anelInterno} />
          <polygon points={ESTRELA} className={styles.estrela} />
        </svg>

        {/* Núcleo = NEX (ou estágio). Tocar abre a grade de escolha (no meio do círculo) */}
        {estagio ? (
          <button type="button" className={styles.nucleo} title="Mudar estágio" onClick={() => setEscolhendo(true)} aria-haspopup="dialog" aria-expanded={escolhendo}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle className={styles.trilho} cx="50" cy="50" r={RAIO_NEX} />
              <circle
                className={styles.progresso}
                cx="50" cy="50" r={RAIO_NEX}
                strokeDasharray={VOLTA_NEX}
                strokeDashoffset={VOLTA_NEX * (1 - estagio / ESTAGIOS.length)}
              />
            </svg>
            <span className={styles.nex}>
              <b>{estagio}</b>
              <small>Estágio</small>
            </span>
          </button>
        ) : (
        <button type="button" className={styles.nucleo} title="Mudar NEX" onClick={() => setEscolhendo(true)} aria-haspopup="dialog" aria-expanded={escolhendo}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle className={styles.trilho} cx="50" cy="50" r={RAIO_NEX} />
            <circle
              className={styles.progresso}
              cx="50" cy="50" r={RAIO_NEX}
              strokeDasharray={VOLTA_NEX}
              strokeDashoffset={VOLTA_NEX * (1 - nex / 100)}
            />
          </svg>
          <span className={styles.nex}>
            <b>{nex}%</b>
            <small>NEX</small>
          </span>
        </button>
        )}

        {escolhendo && (
          <EscolherNivel
            titulo={estagio ? 'Estágio' : 'NEX'}
            opcoes={estagio ? ESTAGIOS.map((n) => ({ valor: n, rotulo: String(n) })) : NEX.map((n) => ({ valor: n, rotulo: `${n}%` }))}
            atual={estagio ?? nex}
            onEscolher={(v) => { setEscolhendo(false); if (estagio) onAlterarEstagio(v); else onAlterarNex(v); }}
            onFechar={() => setEscolhendo(false)}
          />
        )}

        {ORDEM.map((id, i) => {
          const atributo = ATRIBUTOS.find((a) => a.id === id);
          const { x, y } = ponto(i);

                    return (
            <div key={id} className={styles.no} style={{ left: `${x}%`, top: `${y}%` }}>
              {/* Hexágono em SVG: o stroke com stroke-linejoin="round" deixa as quinas suaves */}
              <svg className={styles.hex} viewBox="0 0 100 100" aria-hidden="true">
                <polygon points="50,6 90,29 90,71 50,94 10,71 10,29" />
              </svg>
              <span className={styles.valor}>{atributos[id] ?? 0}</span>
              <span className={styles.sigla}>{atributo.sigla}</span>

              {!editando && (
                <button
                  type="button"
                  className={styles.rolarAtributo}
                  onClick={() => rolar(pedidoAtributo(id, (atributos[id] ?? 0) - (feridos[id] ?? 0)))}
                  aria-label={`Rolar ${atributo.nome} (${formulaDoAtributo((atributos[id] ?? 0) - (feridos[id] ?? 0))})`}
                  title={`Rolar ${atributo.nome}: ${formulaDoAtributo((atributos[id] ?? 0) - (feridos[id] ?? 0))}${feridos[id] ? ' (ferido)' : ''}`}
                />
              )}

              {editando && (
                <>
                  <button className={`${styles.botao} ${styles.menos}`} onClick={() => alterar(id, -1)} aria-label={`Diminuir ${atributo.nome}`}>−</button>
                  <button className={`${styles.botao} ${styles.mais}`} onClick={() => alterar(id, +1)} aria-label={`Aumentar ${atributo.nome}`}>+</button>
                </>
              )}
            </div>
          );
        })}

        <button
          className={styles.editar}
          onClick={() => setEditando((e) => !e)}
          aria-pressed={editando}
          title={editando ? 'Concluir edição' : 'Editar atributos'}
        >
          {editando ? '✓' : '✎'}
        </button>
      </div>
    </div>
  );
}
/** Grade de escolha do NEX (ou estágio), aberta no meio do círculo; fecha ao tocar fora ou com Esc */
function EscolherNivel({ titulo, opcoes, atual, onEscolher, onFechar }) {
  const caixa = useRef(null);
  useEffect(() => {
    const fora = (e) => { if (!caixa.current?.contains(e.target)) onFechar(); };
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();   // o Esc fecha só a grade (não volta ao menu da campanha)
      onFechar();
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    caixa.current?.querySelector('[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [onFechar]);
  return (
    <div ref={caixa} className={styles.escolher} role="dialog" aria-label={`Escolher ${titulo}`}>
      <span className={styles.tituloEscolher}>{titulo}</span>
      <div className={styles.gradeNivel} role="radiogroup" aria-label={titulo} data-poucos={opcoes.length <= 6 || undefined}>
        {opcoes.map((o) => (
          <button key={o.valor} type="button" role="radio" aria-checked={o.valor === atual} onClick={() => onEscolher(o.valor)}>
            {o.rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}
