import { useEffect, useRef, useState } from 'react';
import Modal from '../Modal/Modal';
import styles from './Confirmar.module.scss';

/*
 * Confirmação e aviso no padrão do site (no lugar do confirm/alert do navegador).
 *
 *   if (!(await confirmar({ titulo: 'Apagar o pino?', texto: '…', confirmar: 'Apagar', perigo: true }))) return;
 *   await avisar({ titulo: 'Não foi possível', texto: e.message });
 *
 * Aceita também só o texto: confirmar('Apagar este post-it?').
 * <Confirmacoes /> (montado uma vez no App) mostra a que estiver pendente; Esc/✕/fora = cancelar.
 */
const fila = [];
let avisarTela = null;

function pedir(pedido) {
  return new Promise((resolve) => {
    fila.push({ ...pedido, resolve });
    avisarTela?.();
  });
}

const normalizar = (p) => (typeof p === 'string' ? { texto: p } : p);

/** Pergunta sim/não. Devolve true se confirmou. */
export const confirmar = (p) => pedir({ tipo: 'confirmar', ...normalizar(p) });

/** Só um aviso, com um botão "Entendi". */
export const avisar = (p) => pedir({ tipo: 'avisar', ...normalizar(p) });

export function Confirmacoes() {
  const [, setVersao] = useState(0);
  const botaoPrincipal = useRef(null);
  useEffect(() => {
    avisarTela = () => setVersao((v) => v + 1);
    return () => { avisarTela = null; };
  }, []);

  const atual = fila[0] ?? null;

  // O botão principal já vem com o foco (Enter confirma)
  useEffect(() => { if (atual) setTimeout(() => botaoPrincipal.current?.focus(), 30); }, [atual]);

  function responder(sim) {
    const pedido = fila.shift();
    pedido?.resolve(pedido.tipo === 'avisar' ? undefined : sim);
    setVersao((v) => v + 1);
  }

  const aviso = atual?.tipo === 'avisar';
  return (
    <Modal
      aberto={Boolean(atual)}
      onFechar={() => responder(false)}
      titulo={atual?.titulo ?? (aviso ? 'Aviso' : 'Tem certeza?')}
      largura="440px"
    >
      {atual && (
        <div className={styles.corpo}>
          {atual.texto && <p className={styles.texto}>{atual.texto}</p>}
          <div className={styles.botoes}>
            {!aviso && (
              <button type="button" className={styles.cancelar} onClick={() => responder(false)}>
                {atual.cancelar ?? 'Cancelar'}
              </button>
            )}
            <button
              ref={botaoPrincipal}
              type="button"
              className={`${styles.confirmar} ${atual.perigo ? styles.perigo : ''}`}
              onClick={() => responder(true)}
            >
              {atual.confirmar ?? (aviso ? 'Entendi' : 'Confirmar')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
