import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  const [arrasto, setArrasto] = useState(null);   // { id, x, y, dx, dy, larg, alt, guardar, antesDe }
  const lugares = useRef(new Map());   // id → elemento da carta na mão
  const faixa = useRef(null);          // a faixa "Guardadas"
  const gravar = (nova) => {
    setPref(nova);
    if (chave) try { localStorage.setItem(chaveDaMao(chave), JSON.stringify(nova)); } catch { /* sem espaço: vale só agora */ }
  };
  const posicao = (id) => { const i = pref.ordem.indexOf(id); return i < 0 ? 1e6 : i; };
  const ordenadas = pref.ordem.length ? [...todas].sort((a, b) => posicao(a.id) - posicao(b.id)) : todas;
  const cartas = ordenadas.filter((c) => !pref.ocultas.includes(c.id));
  const guardadas = ordenadas.filter((c) => pref.ocultas.includes(c.id));
  const grupos = GRUPOS_DA_MAO.filter((g) => cartas.some((c) => c.grupo === g.id));
  const doSelecionado = cartas.find((c) => c.id === selecionada)?.grupo;
  const [escolhido, setEscolhido] = useState(doSelecionado ?? grupos[0]?.id ?? null);
  const grupo = grupos.some((g) => g.id === escolhido) ? escolhido : grupos[0]?.id;

  // Começa a arrastar uma carta (da mão ou da faixa): só vira arrasto depois de mexer um pouco,
  // para um toque simples não mover nada
  function apertar(e, c) {
    if (!editando || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const caixa = e.currentTarget.getBoundingClientRect();
    const ini = { x: e.clientX, y: e.clientY };
    const base = { id: c.id, dx: e.clientX - caixa.left, dy: e.clientY - caixa.top, larg: caixa.width, alt: caixa.height };
    let atual = null;
    const alvo = (ev) => {
      const f = faixa.current?.getBoundingClientRect();
      const guardar = Boolean(f && ev.clientX >= f.left && ev.clientX <= f.right && ev.clientY >= f.top - 12 && ev.clientY <= f.bottom + 12);
      let antesDe = null;
      if (!guardar) {
        const outros = ordenadas.filter((o) => o.id !== c.id && !pref.ocultas.includes(o.id) && (!grupos.length || o.grupo === (c.grupo ?? grupo)));
        for (const o of outros) {
          const r = lugares.current.get(o.id)?.getBoundingClientRect();
          if (r && ev.clientX < r.left + r.width / 2) { antesDe = o.id; break; }
        }
      }
      return { guardar, antesDe };
    };
    const mexer = (ev) => {
      if (!atual && Math.hypot(ev.clientX - ini.x, ev.clientY - ini.y) < 6) return;
      atual = { ...base, x: ev.clientX, y: ev.clientY, ...alvo(ev) };
      setArrasto(atual);
    };
    const fim = (ev) => {
      window.removeEventListener('pointermove', mexer);
      window.removeEventListener('pointerup', fim);
      window.removeEventListener('pointercancel', fim);
      if (!atual || ev.type === 'pointercancel') { setArrasto(null); return; }
      const { guardar, antesDe } = atual;
      const ids = ordenadas.map((o) => o.id).filter((x) => x !== c.id);
      if (guardar) {
        ids.push(c.id);
        gravar({ ordem: ids, ocultas: pref.ocultas.includes(c.id) ? pref.ocultas : [...pref.ocultas, c.id] });
      } else {
        const alvoIdx = antesDe ? ids.indexOf(antesDe) : -1;
        if (alvoIdx >= 0) ids.splice(alvoIdx, 0, c.id);
        else {
          // No fim do grupo dela
          let ultimo = -1;
          ids.forEach((x, k) => { if (ordenadas.find((o) => o.id === x)?.grupo === c.grupo) ultimo = k; });
          ids.splice(ultimo + 1, 0, c.id);
        }
        gravar({ ordem: ids, ocultas: pref.ocultas.filter((x) => x !== c.id) });
        if (c.grupo) setEscolhido(c.grupo);
      }
      setArrasto(null);
    };
    window.addEventListener('pointermove', mexer);
    window.addEventListener('pointerup', fim);
    window.addEventListener('pointercancel', fim);
  }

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

  const podePersonalizar = Boolean(chave) && !soVer;
  const arrastada = arrasto ? todas.find((c) => c.id === arrasto.id) : null;

  // A mão que aparece agora: sem a carta arrastada, e com um vão no lugar onde ela vai cair
  let visiveis = grupos.length ? cartas.filter((c) => c.grupo === grupo) : cartas;
  if (arrasto && arrastada) {
    visiveis = visiveis.filter((c) => c.id !== arrasto.id);
    if (!arrasto.guardar && (!grupos.length || arrastada.grupo === grupo || !grupo)) {
      const k = arrasto.antesDe ? visiveis.findIndex((c) => c.id === arrasto.antesDe) : -1;
      visiveis = k >= 0 ? [...visiveis.slice(0, k), arrastada, ...visiveis.slice(k)] : [...visiveis, arrastada];
    }
  }
  const naFaixa = guardadas.filter((c) => !arrasto || c.id !== arrasto.id);
  if (arrasto && arrastada && arrasto.guardar) naFaixa.push(arrastada);

  const corpo = (c) => (
    <>
      {c.custo && <i className={styles.custo} data-custo={c.custo} aria-hidden="true">{SIGLA_DO_CUSTO[c.custo]}</i>}
      <span className={styles.face}>
        <small>{c.tipo}</small>
        {c.arma
          ? <IconeArma id={c.arma} className={styles.desenho} />
          : <span className={styles.icone} aria-hidden="true">{c.icone}</span>}
        <b>{c.nome}</b>
        <em>{c.detalhe}</em>
      </span>
    </>
  );
  const tomDe = (c) => { const cor = c.elemento ? ELEMENTOS[c.elemento]?.cor : null; return cor ? { '--tom': cor } : undefined; };

  return (
    <div className={styles.conjunto}>
      {podePersonalizar && (
        <div className={styles.personalizar}>
          <button type="button" aria-pressed={editando} onClick={() => { setArrasto(null); setEditando((v) => !v); }}>
            {editando ? 'Pronto' : 'Personalizar a mão'}
          </button>
          {editando && pref.ocultas.length > 0 && <button type="button" onClick={() => gravar({ ...pref, ocultas: [] })}>Mostrar tudo</button>}
          {editando && <small>Arraste as cartas para mudar a ordem.</small>}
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
      <div className={styles.mao} data-so-ver={soVer || undefined} data-editando={editando || undefined} role="toolbar" aria-label={soVer ? 'Mão do agente (só para ver)' : 'Mão de ações'}>
        {visiveis.map((c) => (
          <span
            key={c.id}
            ref={(el) => { if (el) lugares.current.set(c.id, el); else lugares.current.delete(c.id); }}
            className={styles.lugar}
            data-editando={editando || undefined}
            data-arrastando={arrasto?.id === c.id || undefined}
            onPointerDown={(e) => apertar(e, c)}
          >
            <button
              type="button"
              className={styles.carta}
              disabled={editando}
              data-tom={c.tom}
              aria-pressed={selecionada === c.id}
              aria-disabled={soVer || c.semAcao || undefined}
              data-sem-acao={c.semAcao || undefined}
              onClick={() => !soVer && (!c.semAcao || selecionada === c.id) && onJogar(selecionada === c.id ? null : c)}
              style={tomDe(c)}
              title={`${c.tipo}: ${c.nome} · ${c.detalhe}${c.custo ? ` · ação ${ROTULO_DO_CUSTO[c.custo].toLowerCase()}` : ''}${c.semAcao ? ' (sem ação para isso neste turno)' : ''}`}
            >
              {corpo(c)}
            </button>
          </span>
        ))}
      </div>
      {editando && (
        <div ref={faixa} className={styles.guardadas} data-sobre={arrasto?.guardar || undefined} aria-label="Cartas guardadas">
          <b>Guardadas<i>{naFaixa.length}</i></b>
          {naFaixa.length === 0 && <small>Arraste aqui as cartas que você não usa.</small>}
          <div className={styles.fila}>
            {naFaixa.map((c) => (
              <span key={c.id} className={styles.lugar} data-mini data-editando data-arrastando={arrasto?.id === c.id || undefined} onPointerDown={(e) => apertar(e, c)}>
                <span className={styles.carta} style={tomDe(c)} data-tom={c.tom}>{corpo(c)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
      {arrasto && arrastada && createPortal(
        <span
          className={`${styles.carta} ${styles.fantasma}`}
          style={{ ...tomDe(arrastada), left: arrasto.x - arrasto.dx, top: arrasto.y - arrasto.dy, width: arrasto.larg, height: arrasto.alt }}
          data-tom={arrastada.tom}
          aria-hidden="true"
        >
          {corpo(arrastada)}
        </span>,
        document.body,
      )}
    </div>
  );
}
