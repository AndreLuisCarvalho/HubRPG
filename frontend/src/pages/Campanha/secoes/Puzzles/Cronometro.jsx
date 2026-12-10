import { useEffect, useRef, useState } from 'react';
import { api } from '../../../../services/api';
import { EVENTO_TENTOU } from '../../PenalidadesDePuzzle';
import { AO_ACABAR, formatarTempo } from './puzzle';
import { IconeRelogio } from './Icones';
import styles from './Puzzles.module.scss';

/**
 * O relógio regressivo do puzzle, igual para todos. O servidor manda quanto falta ("restante") e
 * cada tela conta a partir de quando recebeu (o relógio do aparelho de cada um não importa).
 * Chegou a zero: a tela avisa o servidor, que confere a hora e faz o que o mestre escolheu (uma vez só).
 */
export default function Cronometro({ puzzle, mestre, onMudou, onErro }) {
  const { dados, estado } = puzzle;
  const c = estado.cronometro;
  const [agora, setAgora] = useState(Date.now());
  const base = useRef({ restante: c?.restante ?? 0, em: Date.now() });
  const avisou = useRef(false);
  const chave = c ? `${c.rodando}-${c.restante}-${c.esgotado}` : '';

  // Chegou um estado novo do servidor: conta a partir daqui
  useEffect(() => {
    base.current = { restante: c?.restante ?? 0, em: Date.now() };
    avisou.current = false;
    setAgora(Date.now());
  }, [chave]);   // eslint-disable-line react-hooks/exhaustive-deps

  const rodando = Boolean(c?.rodando) && !estado.resolvido;
  useEffect(() => {
    if (!rodando) return undefined;
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, [rodando]);

  const falta = rodando ? Math.max(0, base.current.restante - (agora - base.current.em)) : (c?.restante ?? 0);

  // Zerou nesta tela: pede ao servidor para encerrar (ele confere a hora)
  useEffect(() => {
    if (!rodando || falta > 0 || avisou.current) return;
    avisou.current = true;
    const deNovo = () => setTimeout(() => { avisou.current = false; setAgora(Date.now()); }, 1000);
    api.tempoAcabou(puzzle.id)
      .then((p) => {
        onMudou(p);
        // Pode ter vindo lado negativo para o meu agente (o tempo real não avisa esta aba)
        window.dispatchEvent(new Event(EVENTO_TENTOU));
        // O servidor ainda não viu zerar (milissegundos de diferença): tenta de novo em 1 s
        if (p.estado.cronometro?.rodando) deNovo();
      })
      .catch(deNovo);
  }, [rodando, falta, puzzle.id, onMudou]);

  if (!c) return null;

  async function acao(nome) {
    onErro('');
    try {
      onMudou(await api.tempoDoPuzzle(puzzle.id, nome));
    } catch (falha) {
      onErro(falha.message);
    }
  }

  const esgotado = !estado.resolvido && (c.esgotado || (rodando && falta <= 0));
  // Vermelho no fim: o último minuto (ou o último quarto, num relógio curto)
  const urgente = !esgotado && rodando && falta <= Math.min(60000, (Number(dados.tempo?.minutos) || 0) * 15000);
  const situacao = estado.resolvido ? 'Parou: resolvido'
    : esgotado ? 'Tempo esgotado'
      : rodando ? 'Correndo'
        : falta < (Number(dados.tempo?.minutos) || 0) * 60000 ? 'Pausado' : 'Ainda não começou';

  return (
    <section className={`${styles.cronometro} ${urgente ? styles.urgente : ''} ${esgotado ? styles.esgotado : ''}`} aria-label="Tempo">
      <IconeRelogio tamanho={20} />
      <div className={styles.tempoTexto}>
        <b role="timer" aria-live="off">{formatarTempo(falta)}</b>
        <small>
          {situacao}
          {esgotado && dados.tempo?.aoAcabar !== 'avisa' && !estado.travadoPorTempo && ' · destravado pelo mestre'}
          {!esgotado && !estado.resolvido && ` · ao acabar: ${AO_ACABAR[dados.tempo?.aoAcabar ?? 'avisa']?.nome.toLowerCase()}`}
        </small>
      </div>
      {mestre && !estado.resolvido && (
        <div className={styles.botoesLinha}>
          {!esgotado && (rodando
            ? <button type="button" className={styles.secundario} onClick={() => acao('pausar')}>Pausar</button>
            : <button type="button" className={styles.primario} onClick={() => acao('iniciar')}>{situacao === 'Pausado' ? 'Continuar' : 'Iniciar'}</button>)}
          <button type="button" className={styles.secundario} onClick={() => acao('mais')}>+1 min</button>
          <button type="button" className={styles.secundario} onClick={() => acao('zerar')}>Zerar</button>
        </div>
      )}
    </section>
  );
}
