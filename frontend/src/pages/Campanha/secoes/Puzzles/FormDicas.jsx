import Contador from '../../../../components/Contador/Contador';
import { reduzirDocumento } from '../../../../services/imagem';
import { PERICIAS } from '../../../../sistemas/ordemParanormal/modelo';
import { AO_ACABAR, MAX_DICAS, novaDica, PERICIAS_DE_PUZZLE } from './puzzle';
import styles from './Puzzles.module.scss';

const nomeDaPericia = (id) => PERICIAS.find((p) => p.id === id)?.nome ?? id;

/**
 * Dicas (até 3, cada uma com DT opcional) e o teste de perícia que as dá; e o relógio regressivo.
 * Sem DT = só o mestre libera. Com DT = o teste que alcança a DT ganha a dica.
 */
export default function FormDicas({ dados, onMudar, Escolha, onErro }) {
  const dicas = dados.dicas ?? [];
  const pericias = dados.testeDicas?.pericias ?? [];
  const tempo = dados.tempo ?? { minutos: 0, aoAcabar: 'avisa' };
  const mudarDica = (i, mudancas) => onMudar('dicas', dicas.map((d, j) => (j === i ? { ...d, ...mudancas } : d)));
  const comDt = dicas.some((d) => Number(d.dt) > 0);
  const opcoesDePericia = [...new Set([...PERICIAS_DE_PUZZLE, ...pericias])];

  function alternarPericia(id) {
    const nova = pericias.includes(id) ? pericias.filter((p) => p !== id) : [...pericias, id];
    onMudar('testeDicas', { ...dados.testeDicas, pericias: nova });
  }

  async function imagemDaDica(i, e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      mudarDica(i, { imagem: await reduzirDocumento(arquivo, 900, 0.8) });
    } catch {
      onErro('Não foi possível ler essa imagem');
    }
  }

  return (
    <>
      <fieldset className={styles.grupo}>
        <legend>Dicas</legend>
        {dicas.length === 0 && <small className={styles.ajuda}>Até {MAX_DICAS} dicas. Você libera na mesa, ou o grupo ganha num teste de perícia.</small>}
        <ol className={styles.listaDicas}>
          {dicas.map((d, i) => (
            <li key={d.id}>
              <span className={styles.numeroSimbolo}>{i + 1}</span>
              <div className={styles.corpoDica}>
                <textarea rows={2} value={d.texto} onChange={(e) => mudarDica(i, { texto: e.target.value })} placeholder="Ex.: A música para sempre no mesmo compasso." maxLength={400} />
                <div className={styles.botoesLinha}>
                  {d.imagem && <img src={d.imagem} alt="" className={styles.miniDica} />}
                  <label className={`${styles.secundario} ${styles.botaoPequeno}`}>
                    {d.imagem ? 'Trocar imagem' : '+ Imagem'}
                    <input type="file" accept="image/*" onChange={(e) => imagemDaDica(i, e)} hidden />
                  </label>
                  {d.imagem && <button type="button" className={`${styles.secundario} ${styles.botaoPequeno}`} onClick={() => mudarDica(i, { imagem: '' })}>Tirar</button>}
                  <label className={styles.dtDica}>
                    <span>DT</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={60}
                      value={Number(d.dt) || ''}
                      onChange={(e) => mudarDica(i, { dt: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })}
                      placeholder="—"
                      aria-label={`DT da dica ${i + 1} (vazio = só você libera)`}
                    />
                  </label>
                  <button type="button" className={`${styles.perigo} ${styles.botaoPequeno}`} onClick={() => onMudar('dicas', dicas.filter((_, j) => j !== i))} aria-label={`Apagar a dica ${i + 1}`}>Apagar</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        {dicas.length < MAX_DICAS && (
          <button
            type="button"
            className={styles.secundario}
            style={{ justifySelf: 'start' }}
            onClick={() => onMudar('dicas', [...dicas, novaDica(15 + dicas.length * 5)])}
          >
            + Dica
          </button>
        )}

        {dicas.length > 0 && (
          <div className={styles.campo}>
            <span>Teste de perícia que dá as dicas</span>
            <div className={styles.escolha} role="group" aria-label="Perícias que valem">
              {opcoesDePericia.map((id) => (
                <button key={id} type="button" aria-pressed={pericias.includes(id)} onClick={() => alternarPericia(id)}>
                  {nomeDaPericia(id)}
                </button>
              ))}
            </div>
            <select
              className={styles.outraPericia}
              value=""
              onChange={(e) => e.target.value && alternarPericia(e.target.value)}
              aria-label="Outra perícia"
            >
              <option value="">+ Outra perícia…</option>
              {PERICIAS.filter((p) => !opcoesDePericia.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
            <small className={styles.ajuda}>
              {comDt
                ? 'Na mesa você abre o teste; cada um rola uma vez. Ganha as dicas cuja DT o resultado alcançou. Sem DT = só você libera.'
                : 'Ponha uma DT nas dicas para o grupo poder ganhá-las no teste. Sem DT, só você libera.'}
            </small>
          </div>
        )}
      </fieldset>

      <fieldset className={styles.grupo}>
        <legend>Tempo</legend>
        <div className={styles.linha}>
          <div className={styles.campo}>
            <span>Minutos</span>
            <div className={styles.tentativasForm}>
              <Contador rotulo="Minutos" valor={Number(tempo.minutos) || 0} min={0} max={120} onMudar={(v) => onMudar('tempo', { ...tempo, minutos: v })} />
              <small className={styles.ajuda}>{Number(tempo.minutos) ? 'Você inicia o relógio na mesa.' : '0 = sem tempo.'}</small>
            </div>
          </div>
          {Number(tempo.minutos) > 0 && (
            <div className={styles.campo}>
              <span>Quando acaba</span>
              <Escolha
                rotulo="Quando o tempo acaba"
                valor={tempo.aoAcabar ?? 'avisa'}
                onMudar={(v) => onMudar('tempo', { ...tempo, aoAcabar: v })}
                opcoes={Object.entries(AO_ACABAR).map(([id, a]) => ({ id, nome: a.nome, titulo: a.descricao }))}
              />
              <small className={styles.ajuda}>{AO_ACABAR[tempo.aoAcabar ?? 'avisa']?.descricao}</small>
            </div>
          )}
        </div>
      </fieldset>
    </>
  );
}
