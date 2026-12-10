import { useState } from 'react';
import { ATRIBUTOS } from '../../../modelo';
import { dado } from '../../../cenasSah';
import {
  ATRIBUTO_DO_FERIMENTO, EFEITOS_MEDO, efeitosDeMedo, ferimentosDe, rolarEfeitoDeMedo,
} from '../../../medo';
import styles from './Medo.module.scss';
import { confirmar } from '../../../../../components/Confirmar/Confirmar';

const nomeDoAtributo = (id) => ATRIBUTOS.find((a) => a.id === id)?.nome ?? id;

/**
 * Sobrevivendo ao Horror, abaixo das orbes:
 *  - Ferimentos debilitantes (sempre): rola 1d6 do atributo; cada um tira 1d20 dos testes dele
 *    (no Vigor, baixa também o PV máximo). ✕ = curado.
 *  - Efeitos de medo (só com as regras de medo da campanha e SAN 0): aviso com o botão que rola 2d10.
 */
export default function Medo({ dados, san, regrasMedo, onAlterarDados }) {
  const [aviso, setAviso] = useState('');
  const ferimentos = ferimentosDe(dados);
  const efeitos = efeitosDeMedo(dados);
  const comMedo = regrasMedo && san === 0;

  function ferir() {
    const d6 = dado(6);
    const atributo = ATRIBUTO_DO_FERIMENTO[d6 - 1];
    if (!atributo) {
      setAviso('1d6 = 6: ferimento superficial, nenhum atributo afetado.');
      return;
    }
    setAviso(`1d6 = ${d6}: ${nomeDoAtributo(atributo)}.`);
    onAlterarDados({ ferimentos: [...ferimentos, { uid: `${Date.now().toString(36)}${d6}`, atributo }] });
  }

  const curar = (uid) => onAlterarDados({ ferimentos: ferimentos.filter((f) => f.uid !== uid) });

  function sentirMedo(extra = 0) {
    onAlterarDados({ efeitosMedo: [...efeitos, rolarEfeitoDeMedo(dados, extra)] });
  }
  const tirarEfeito = (uid) => onAlterarDados({ efeitosMedo: efeitos.filter((e) => e.uid !== uid) });

  return (
    <div className={styles.medo}>
      {comMedo && (
        <section className={styles.aviso} aria-label="Efeitos de medo">
          <header>
            <b>Sanidade 0: o medo toma conta</b>
            <small>A cada dano mental (ou ao chegar a 0), role um efeito. Tudo passa ao recuperar 1 SAN.</small>
          </header>
          <div className={styles.botoes}>
            <button type="button" className={styles.rolar} onClick={() => sentirMedo()}>
              🎲 Efeito de medo (2d10{efeitos.length ? `+${efeitos.length}` : ''})
            </button>
            {efeitos.length > 0 && (
              <button
                type="button"
                onClick={async () => (await confirmar({
                  titulo: 'Se entregar para o medo?',
                  texto: 'Rola um segundo efeito com +5. Na rodada seguinte, recupera 1d4 SAN por nível e se livra de paralisia e inconsciência. Uma vez por sessão.',
                  confirmar: 'Me entregar',
                  perigo: true,
                })) && sentirMedo(5)}
                title="Uma vez por sessão: segundo efeito com +5; na rodada seguinte recupera 1d4 SAN por nível"
              >
                Se entregar para o medo (+5)
              </button>
            )}
          </div>
          {efeitos.length > 0 && (
            <ul className={styles.efeitos}>
              {efeitos.map((e) => {
                const info = EFEITOS_MEDO[e.n] ?? EFEITOS_MEDO[20];
                return (
                  <li key={e.uid}>
                    <div>
                      <b>{e.n}. {info.nome}</b>
                      <p>{info.texto}</p>
                      {e.trauma && <p className={styles.extra}>{e.trauma}</p>}
                      <small>2d10: {e.conta}</small>
                    </div>
                    <button type="button" onClick={() => tirarEfeito(e.uid)} aria-label={`Tirar ${info.nome}`} title="Tirar este efeito">✕</button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className={styles.dica}>
            Acalmar: um aliado treinado em Diplomacia, Profissão (psicólogo) ou Religião gasta uma ação padrão e testa (DT 20, +5 por vez na cena); passou, você recupera 1 SAN.
          </p>
        </section>
      )}

      <section className={styles.ferimentos} aria-label="Ferimentos debilitantes">
        {ferimentos.map((f) => (
          <span key={f.uid} className={styles.ferida} title={f.atributo === 'vig' ? '−1d20 nos testes de Vigor e −1 PV máximo por 5% de NEX' : `−1d20 nos testes de ${nomeDoAtributo(f.atributo)}`}>
            🩸 {nomeDoAtributo(f.atributo)} −1d20
            <button type="button" onClick={() => curar(f.uid)} aria-label={`Curar ferimento: ${nomeDoAtributo(f.atributo)}`} title="Curado (Medicina DT 20 no interlúdio e depois dormir)">✕</button>
          </span>
        ))}
        <button type="button" className={styles.ferir} onClick={ferir} title="Falhou no Fortitude contra dano massivo: em vez de cair a 0 PV, rola o atributo ferido">
          + Ferimento debilitante
        </button>
        {aviso && <small className={styles.resultado} aria-live="polite">{aviso}</small>}
      </section>
    </div>
  );
}
