import { useState } from 'react';
import { ELEMENTOS } from '../../../../sistemas/ordemParanormal/modelo';
import { GRUPOS_DA_MAO } from './acoesCombate';
import IconeArma from './IconeArma';
import { ROTULO_DO_CUSTO, SIGLA_DO_CUSTO } from './economia';
import styles from './MaoDeCartas.module.scss';

/**
 * A mão de quem age: as ações em cartas lado a lado. Clicar numa carta a põe em jogo (sobe e acende)
 * e abre o painel da ação; clicar de novo a recolhe. Cartas com "grupo" ganham abas em cima
 * (Armas, Ataques, Rituais, Curas, Outros; só as que têm cartas). "virada": a mão de uma ameaça
 * vista pelos jogadores, só o verso.
 */
/* Personalizar a mão: ordem e cartas escondidas, por agente, guardadas neste aparelho */
const chaveDaMao = (chave) => `hubrpg:mao:${chave}`;
function lerMao(chave) {
  try { return { ordem: [], ocultas: [], ...JSON.parse(localStorage.getItem(chaveDaMao(chave)) || '{}') }; } catch { return { ordem: [], ocultas: [] }; }
}

export default function MaoDeCartas({ cartas: todas, selecionada, virada, soVer, onJogar, chave = null }) {
  const [pref, setPref] = useState(() => (chave ? lerMao(chave) : { ordem: [], ocultas: [] }));
  const [editando, setEditando] = useState(false);
  const gravar = (nova) => {
    setPref(nova);
    if (chave) try { localStorage.setItem(chaveDaMao(chave), JSON.stringify(nova)); } catch { /* sem espaço: vale só agora */ }
  };
  const posicao = (id) => { const i = pref.ordem.indexOf(id); return i < 0 ? 1e6 : i; };
  const ordenadas = pref.ordem.length ? [...todas].sort((a, b) => posicao(a.id) - posicao(b.id)) : todas;
  const cartas = editando ? ordenadas : ordenadas.filter((c) => !pref.ocultas.includes(c.id));
  // Mover uma carta dentro do grupo: troca de lugar com a vizinha na ordem geral
  function mover(id, passo) {
    const ids = ordenadas.map((c) => c.id);
    const grupoDaCarta = ordenadas.find((c) => c.id === id)?.grupo;
    const doGrupo = ordenadas.filter((c) => c.grupo === grupoDaCarta).map((c) => c.id);
    const alvo = doGrupo[doGrupo.indexOf(id) + passo];
    if (!alvo) return;
    const a = ids.indexOf(id); const b = ids.indexOf(alvo);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    gravar({ ...pref, ordem: ids });
  }
  const alternarOculta = (id) => gravar({ ...pref, ocultas: pref.ocultas.includes(id) ? pref.ocultas.filter((x) => x !== id) : [...pref.ocultas, id] });
  const grupos = GRUPOS_DA_MAO.filter((g) => cartas.some((c) => c.grupo === g.id));
  const doSelecionado = cartas.find((c) => c.id === selecionada)?.grupo;
  const [escolhido, setEscolhido] = useState(doSelecionado ?? grupos[0]?.id ?? null);
  const grupo = grupos.some((g) => g.id === escolhido) ? escolhido : grupos[0]?.id;

  if (virada) {
    return (
      <div className={styles.mao} data-virada aria-label="Mão da ameaça (escondida)">
        {[0, 1, 2].map((i) => (
          <span key={i} className={styles.carta} aria-hidden="true">
            <span className={styles.verso}><i /></span>
          </span>
        ))}
      </div>
    );
  }

  const visiveis = grupos.length ? cartas.filter((c) => c.grupo === grupo) : cartas;
  const podePersonalizar = Boolean(chave) && !soVer;
  return (
    <div className={styles.conjunto}>
      {podePersonalizar && (
        <div className={styles.personalizar}>
          <button type="button" aria-pressed={editando} onClick={() => setEditando((v) => !v)}>
            {editando ? 'Pronto' : 'Personalizar a mão'}
          </button>
          {editando && pref.ocultas.length > 0 && <button type="button" onClick={() => gravar({ ...pref, ocultas: [] })}>Mostrar tudo</button>}
          {editando && <small>Reordene com as setas e esconda o que não usa.</small>}
        </div>
      )}
      {grupos.length > 1 && (
        <div className={styles.abas} role="tablist" aria-label="Tipos de ação">
          {grupos.map((g) => {
            const n = cartas.filter((c) => c.grupo === g.id).length;
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={g.id === grupo}
                data-grupo={g.id}
                onClick={() => setEscolhido(g.id)}
              >
                {g.rotulo}<i>{n}</i>
              </button>
            );
          })}
        </div>
      )}
      <div className={styles.mao} data-so-ver={soVer || undefined} role="toolbar" aria-label={soVer ? 'Mão do agente (só para ver)' : 'Mão de ações'}>
        {visiveis.map((c) => {
          const cor = c.elemento ? ELEMENTOS[c.elemento]?.cor : null;
          const oculta = pref.ocultas.includes(c.id);
          return (
            <span key={c.id} className={styles.lugar} data-editando={editando || undefined} data-oculta={(editando && oculta) || undefined}>
            <button
              type="button"
              className={styles.carta}
              disabled={editando}
              data-tom={c.tom}
              aria-pressed={selecionada === c.id}
              aria-disabled={soVer || c.semAcao || undefined}
              data-sem-acao={c.semAcao || undefined}
              onClick={() => !soVer && (!c.semAcao || selecionada === c.id) && onJogar(selecionada === c.id ? null : c)}
              style={cor ? { '--tom': cor } : undefined}
              title={`${c.tipo}: ${c.nome} · ${c.detalhe}${c.custo ? ` · ação ${ROTULO_DO_CUSTO[c.custo].toLowerCase()}` : ''}${c.semAcao ? ' (sem ação para isso neste turno)' : ''}`}
            >
              {c.custo && <i className={styles.custo} data-custo={c.custo} aria-hidden="true">{SIGLA_DO_CUSTO[c.custo]}</i>}
              <span className={styles.face}>
                <small>{c.tipo}</small>
                {c.arma
                  ? <IconeArma id={c.arma} className={styles.desenho} />
                  : <span className={styles.icone} aria-hidden="true">{c.icone}</span>}
                <b>{c.nome}</b>
                <em>{c.detalhe}</em>
              </span>
            </button>
            {editando && (
              <span className={styles.ajustes}>
                <button type="button" onClick={() => mover(c.id, -1)} aria-label={`Mover ${c.nome} para antes`}>◂</button>
                <button type="button" onClick={() => alternarOculta(c.id)} aria-pressed={oculta} aria-label={oculta ? `Mostrar ${c.nome}` : `Esconder ${c.nome}`}>{oculta ? 'Mostrar' : 'Esconder'}</button>
                <button type="button" onClick={() => mover(c.id, 1)} aria-label={`Mover ${c.nome} para depois`}>▸</button>
              </span>
            )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
