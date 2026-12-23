import { useEffect, useRef, useState } from 'react';
import { OrbeMini } from '../../../../../components';
import styles from './CardFicha.module.scss';

/**
 * Cartão de uma ficha. comMenu = false: sem o menu ⋯ (jogador). ficha.basica: agente de outro jogador
 * visto por um jogador — só nome, foto e resumo, sem abrir. doDono: o agente de quem está olhando, em
 * formato de retrato (foto alta, barras e atributos), com "Abrir ficha" e o menu só de editar e apagar.
 */
export default function CardFicha({ ficha, sistema, destinos, onAbrir, onDuplicar, onMover, onExcluir, comMenu = true, selo, doDono = false }) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const menuRef = useRef(null);

  const basica = Boolean(ficha.basica);
  const estado = basica ? null : sistema?.estado?.(ficha.dados);
  const recursos = basica ? [] : sistema?.recursos(ficha.dados) ?? [];
  const destaques = basica ? [] : sistema?.destaques?.(ficha.dados) ?? [];
  const atributos = doDono ? sistema?.atributos?.(ficha.dados) ?? [] : [];
  // Agente de outro jogador: só o cartão, sem abrir
  const abrivel = !basica;

  // Fecha o menu ao clicar fora dele
  useEffect(() => {
    if (!menuAberto) return;
    function clicouFora(e) {
      if (!menuRef.current?.contains(e.target)) {
        setMenuAberto(false);
        setConfirmando(false);
      }
    }
    document.addEventListener('pointerdown', clicouFora);
    return () => document.removeEventListener('pointerdown', clicouFora);
  }, [menuAberto]);

  // Executa uma ação do menu e fecha ele
  const acao = (fn) => () => {
    setMenuAberto(false);
    setConfirmando(false);
    fn();
  };

  const classes = [
    styles.card,
    estado && styles[estado.id],
    menuAberto && styles.comMenu,
    basica && styles.basica,
    doDono && styles.doDono,
  ].filter(Boolean).join(' ');

  return (
    <article
      className={classes}
      onClick={abrivel ? onAbrir : undefined}
      onKeyDown={(e) => abrivel && e.key === 'Enter' && e.target === e.currentTarget && onAbrir()}
      role={abrivel ? 'link' : undefined}
      tabIndex={abrivel ? 0 : undefined}
      aria-label={abrivel ? `Abrir ficha de ${ficha.nome}` : undefined}
    >
      {selo && <span className={styles.selo}>{selo}</span>}
      {estado && <span className={`${styles.estado} ${styles[estado.id]}`}>{estado.rotulo}</span>}

      <header className={styles.cabecalho}>
        <span className={styles.avatar} aria-hidden="true">
          {ficha.imagem ? <img src={ficha.imagem} alt="" /> : ficha.nome.charAt(0)}
        </span>

        <div className={styles.identidade}>
          <h2 className={styles.nome} title={ficha.nome}>{ficha.nome}</h2>
          {sistema && <span className={styles.resumo}>{sistema.resumo(ficha.dados)}</span>}
          {ficha.dados?.jogador && <span className={styles.jogador}>Jogador: {ficha.dados.jogador}</span>}
        </div>

        {/* stopPropagation: clicar no menu não pode abrir a ficha */}
        {comMenu && !basica && <div className={styles.menuArea} ref={menuRef} onClick={(e) => e.stopPropagation()}>
          <button
            className={styles.mais}
            onClick={() => setMenuAberto((a) => !a)}
            aria-label="Mais ações"
            aria-expanded={menuAberto}
          >
            ⋯
          </button>

          {menuAberto && (
            <div className={styles.menu} role="menu">
              {doDono ? (<>
                <button role="menuitem" onClick={acao(onAbrir)}>Editar</button>
                <button role="menuitem" className={styles.excluir} onClick={acao(onExcluir)}>Apagar</button>
              </>) : (<>
              <button role="menuitem" onClick={acao(onAbrir)}>Abrir ficha</button>
              <button role="menuitem" onClick={acao(onDuplicar)}>Duplicar</button>
              {destinos.map((d) => (
                <button key={d.tipo} role="menuitem" onClick={acao(() => onMover(d.tipo))}>
                  Mover para {d.rotulo}
                </button>
              ))}
              {confirmando ? (
                <button role="menuitem" className={styles.confirmar} onClick={acao(onExcluir)}>
                  Confirmar exclusão
                </button>
              ) : (
                <button role="menuitem" className={styles.excluir} onClick={() => setConfirmando(true)}>
                  Excluir
                </button>
              )}
              </>)}
            </div>
          )}
        </div>}
      </header>

      {doDono && recursos.length > 0 && (
        <div className={styles.barras}>
          {recursos.map((r) => (
            <div key={r.id} className={styles.barra} style={{ '--cor-barra': r.cor }}>
              <span>{r.nome}</span>
              <i aria-hidden="true"><b style={{ width: `${r.maximo > 0 ? Math.min(100, Math.max(0, (r.atual / r.maximo) * 100)) : 0}%` }} /></i>
              <strong>{r.atual}/{r.maximo}</strong>
            </div>
          ))}
        </div>
      )}

      {atributos.length > 0 && (
        <div className={styles.atributos}>
          {atributos.map((a) => (
            <div key={a.sigla} title={a.nome}><b>{a.valor}</b><span>{a.sigla}</span></div>
          ))}
        </div>
      )}

      {!doDono && recursos.length > 0 && (
        <div className={styles.orbes}>
          {recursos.map((r) => (
            <OrbeMini key={r.id} nome={r.nome} atual={r.atual} maximo={r.maximo} cor={r.cor} />
          ))}
        </div>
      )}

      {destaques.length > 0 && (
        <div className={styles.destaques}>
          {(doDono ? destaques.slice(0, 2) : destaques).map((d) => (
            <div key={d.rotulo} className={styles.destaque}>
              <b title={String(d.valor)}>{d.valor}</b>
              <span>{d.rotulo}</span>
            </div>
          ))}
        </div>
      )}

      {/* O clique sobe para o cartão, que abre a ficha */}
      {doDono && <button type="button" className={styles.abrirFicha}>Abrir ficha</button>}
    </article>
  );
}