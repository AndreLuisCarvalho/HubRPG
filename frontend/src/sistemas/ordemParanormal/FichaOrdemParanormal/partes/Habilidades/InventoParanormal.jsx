import styles from './InventoParanormal.module.scss';

const DT_BASE_INVENTO = 15;
const DT_POR_ATIVACAO = 5;

// DT de Profissão para ativar o invento: 15, +5 por ativação já feita na missão
const dtDoInvento = (invento) => DT_BASE_INVENTO + DT_POR_ATIVACAO * Math.max(0, invento?.ativacoes ?? 0);

/**
 * Controle do poder Invenção Paranormal (origem Inventor Paranormal): quantas vezes o invento
 * foi ativado na missão (a DT sobe 5 a cada uma) e se ele enguiçou. Manutenção volta tudo ao início.
 */
export default function InventoParanormal({ dados, onAlterarDados }) {
  const invento = dados.invento ?? {};
  const ativacoes = Math.max(0, invento.ativacoes ?? 0);
  const enguicado = Boolean(invento.enguicado);

  const salvar = (novo) => onAlterarDados({ invento: { ativacoes, enguicado, ...novo } });

  return (
    <section className={`${styles.invento} ${enguicado ? styles.enguicado : ''}`} aria-label="Invenção Paranormal">
      <header>
        <span>Invenção Paranormal</span>
        <b>{enguicado ? 'Enguiçado' : 'Funcionando'}</b>
      </header>

      <p className={styles.dt}>
        DT de Profissão para ativar <strong>{dtDoInvento({ ativacoes })}</strong>
        <small>{ativacoes} {ativacoes === 1 ? 'ativação' : 'ativações'} nesta missão</small>
      </p>

      <div className={styles.botoes}>
        <button type="button" onClick={() => salvar({ ativacoes: ativacoes + 1 })} disabled={enguicado}>
          Ativou (+5 na DT)
        </button>
        <button type="button" onClick={() => salvar({ ativacoes: Math.max(0, ativacoes - 1) })} disabled={ativacoes === 0}>
          Desfazer
        </button>
        <button type="button" aria-pressed={enguicado} onClick={() => salvar({ enguicado: !enguicado })}>
          {enguicado ? 'Não está enguiçado' : 'Enguiçou'}
        </button>
        <button type="button" onClick={() => salvar({ ativacoes: 0, enguicado: false })} disabled={!ativacoes && !enguicado}>
          Manutenção (DT volta a 15)
        </button>
      </div>
    </section>
  );
}
