import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Seletor from '../../../../components/Seletor/Seletor';
import CartaItem from './CartaItem';
import styles from './Leques.module.scss';

/*
 * Leques de cartas da aba Itens: várias cartas num monte. Na mesa aparece o monte (a carta de cima e
 * as de trás); ao clicar, as cartas se abrem em arco por cima da tela.
 * O leque guarda nome, cena do Roteiro ({ missaoId, cenaId }) e sessão; cada item, dados.lequeId.
 */

export const nomeDoLeque = (leque) => leque?.nome?.trim() || 'Leque sem nome';

/** O que aparece de cena e sessão do leque (para o mestre, a cena; para todos, a sessão) */
export function detalhesDoLeque(leque, { sessoes = [], cenas = [] } = {}) {
  const d = leque?.dados ?? {};
  const sessao = sessoes.find((s) => s.id === d.sessaoId);
  const cena = d.cena && cenas.find((c) => c.valor === `${d.cena.missaoId}:${d.cena.cenaId}`);
  return [
    cena && `Cena: ${cena.rotulo}`,
    sessao && `Sessão ${sessao.numero}${sessao.titulo ? ` · ${sessao.titulo}` : ''}`,
  ].filter(Boolean);
}

/** O monte na mesa: a carta de cima e duas atrás; recebe cartas arrastadas */
export function MonteDeCartas({ leque, itens, detalhes, onAbrir, sobre }) {
  const topo = itens[0];
  return (
    <button
      type="button"
      className={styles.monte}
      data-alvo={`leque:${leque.id}`}
      data-sobre={sobre || undefined}
      onClick={onAbrir}
      aria-label={`Abrir o leque ${nomeDoLeque(leque)} (${itens.length} cartas)`}
    >
      <span className={styles.atras} aria-hidden="true" />
      <span className={styles.atras} aria-hidden="true" />
      <span className={styles.cartaDoTopo}>{topo && <CartaItem item={topo} />}</span>
      <span className={styles.etiqueta}>
        <b>{nomeDoLeque(leque)}</b>
        <small>{itens.length} {itens.length === 1 ? 'carta' : 'cartas'}{detalhes.length ? ` · ${detalhes.join(' · ')}` : ''}</small>
      </span>
    </button>
  );
}

/**
 * O leque aberto: as cartas em arco, por cima de tudo. Clicar numa carta abre ela; clicar fora fecha.
 * Mestre: arrastar uma carta para fora tira ela do leque.
 */
export function LequeAberto({ leque, itens, detalhes, mestre, pessoal = false, arrasto, onAbrirCarta, onFechar, onEditar, onDesfazer }) {
  const [largura, setLargura] = useState(() => window.innerWidth);
  useEffect(() => {
    const medir = () => setLargura(window.innerWidth);
    window.addEventListener('resize', medir);
    const esc = (e) => e.key === 'Escape' && !document.querySelector('dialog[open]') && onFechar();
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('resize', medir); window.removeEventListener('keydown', esc); };
  }, [onFechar]);

  const n = itens.length;
  const carta = Math.min(210, Math.max(130, largura * 0.26));
  const passo = n > 1 ? Math.min(carta * 0.62, (Math.min(largura, 1100) * 0.82 - carta) / (n - 1)) : 0;
  const giro = n > 1 ? Math.min(9, 48 / (n - 1)) : 0;
  const arrastando = arrasto.atual?.origem === 'leque' ? arrasto.atual : null;
  // Solta longe das outras cartas do leque = sai do leque
  const vaiSair = arrastando && !String(arrastando.sobre ?? '').startsWith('item:');

  return createPortal(
    <div
      className={styles.fundo}
      data-barreira
      // Clicar em qualquer lugar fora das cartas e dos botões fecha o leque
      onClick={(e) => { if (!e.target.closest('[data-alvo^="item:"], button')) onFechar(); }}
      role="presentation"
    >
      <header className={styles.cabeca}>
        <div>
          <small>Leque</small>
          <h2>{nomeDoLeque(leque)}</h2>
          {detalhes.length > 0 && <p>{detalhes.join(' · ')}</p>}
        </div>
        <div className={styles.acoes}>
          {(mestre || pessoal) && <button type="button" onClick={onEditar}>Editar leque</button>}
          {(mestre || pessoal) && <button type="button" onClick={onDesfazer}>Desfazer leque</button>}
          <button type="button" onClick={onFechar} aria-label="Fechar o leque">✕</button>
        </div>
      </header>

      <div className={styles.mao} style={{ '--carta': `${carta}px` }}>
        {itens.map((item, i) => {
          const meio = i - (n - 1) / 2;
          const voando = arrastando?.id === item.id;
          const transform = voando
            ? `translate(${meio * passo + arrastando.dx}px, ${arrastando.dy}px) rotate(0deg) scale(1.04)`
            : `translateX(${meio * passo}px) translateY(${Math.abs(meio) * Math.abs(meio) * 3}px) rotate(${meio * giro}deg)`;
          return (
            <div
              key={item.id}
              className={styles.naMao}
              data-alvo={`item:${item.id}`}
              data-voando={voando || undefined}
              data-sair={(voando && vaiSair) || undefined}
              style={{ transform, zIndex: voando ? 50 : i + 1, '--atraso': `${i * 40}ms` }}
              {...arrasto.pegar(item.id, 'leque')}
            >
              <CartaItem item={item} onAbrir={() => onAbrirCarta(item)} />
            </div>
          );
        })}
      </div>

      <p className={styles.dicaLeque}>
        {mestre
          ? (vaiSair ? 'Solte para tirar a carta do leque' : 'Toque numa carta para abrir. Arraste uma carta para fora para tirar do leque.')
          : 'Toque numa carta para abrir.'}
      </p>
    </div>,
    // Dentro do layout da campanha (lá estão as cores do tema); fora da página, que rola
    document.querySelector('[style*="--cor"]') ?? document.body,
  );
}

/** Nome, cena e sessão do leque (logo depois de criar, e em "Editar leque") */
export function FormLeque({ inicial, cenas, sessoes, onSalvar, onCancelar }) {
  const [nome, setNome] = useState(inicial.nome ?? '');
  // A janela põe o foco no "Fechar" ao abrir: o nome recebe o foco logo depois (já dá para digitar)
  const campoNome = useRef(null);
  useEffect(() => {
    const espera = setTimeout(() => campoNome.current?.focus(), 30);
    return () => clearTimeout(espera);
  }, []);
  const [cena, setCena] = useState(inicial.dados?.cena ? `${inicial.dados.cena.missaoId}:${inicial.dados.cena.cenaId}` : '');
  const [sessaoId, setSessaoId] = useState(inicial.dados?.sessaoId ? String(inicial.dados.sessaoId) : '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  async function enviar(e) {
    e.preventDefault();
    const [missaoId, ...resto] = cena.split(':');
    try {
      setSalvando(true);
      await onSalvar({
        ...inicial,
        nome: nome.trim(),
        dados: {
          ...inicial.dados,
          cena: cena ? { missaoId: Number(missaoId), cenaId: resto.join(':') } : null,
          sessaoId: sessaoId ? Number(sessaoId) : null,
        },
      });
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar}>
      <label className={styles.campo}>
        <span>Nome do leque</span>
        <input ref={campoNome} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Porão da igreja" maxLength={60} />
      </label>
      <div className={styles.campo}>
        <span>Cena do Roteiro</span>
        <Seletor valor={cena} opcoes={[{ valor: '', rotulo: 'Nenhuma' }, ...cenas]} rotulo="Cena do Roteiro" onMudar={setCena} />
        <small>{cenas.length ? 'No modo mesa, a cena mostra este leque.' : 'Nenhuma cena no Roteiro ainda.'}</small>
      </div>
      <div className={styles.campo}>
        <span>Sessão</span>
        <Seletor
          valor={sessaoId}
          opcoes={[{ valor: '', rotulo: 'Nenhuma' }, ...sessoes.map((s) => ({ valor: String(s.id), rotulo: `Sessão ${s.numero}`, detalhe: s.titulo }))]}
          rotulo="Sessão"
          onMudar={setSessaoId}
        />
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className={styles.botoes}>
        <button type="button" className={styles.secundario} onClick={onCancelar}>Depois</button>
        <button type="submit" className={styles.primario} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar leque'}</button>
      </div>
    </form>
  );
}

/** Leque pessoal do jogador: um nome e as cartas dele que quer juntar (só ele vê, fica neste aparelho) */
export function FormLequePessoal({ inicial, cartas, onSalvar, onCancelar }) {
  const [nome, setNome] = useState(inicial.nome ?? '');
  const [marcadas, setMarcadas] = useState(inicial.itemIds ?? []);
  const alternar = (id) => setMarcadas((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const valido = nome.trim() && marcadas.length >= 2;
  return (
    <form
      className={styles.form}
      onSubmit={(e) => { e.preventDefault(); if (valido) onSalvar({ ...inicial, nome: nome.trim(), itemIds: marcadas }); }}
    >
      <label className={styles.campo}>
        <span>Nome do leque</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Kit de campo" maxLength={60} autoFocus />
      </label>
      <fieldset className={styles.campo}>
        <legend>Cartas do leque <small>(marque ao menos duas)</small></legend>
        <ul className={styles.escolhaDeCartas}>
          {cartas.map((c) => (
            <li key={c.id}>
              <label>
                <input type="checkbox" checked={marcadas.includes(c.id)} onChange={() => alternar(c.id)} />
                <span>{c.nome}</span>
              </label>
            </li>
          ))}
        </ul>
        {cartas.length < 2 && <small>Você ainda não tem cartas soltas suficientes.</small>}
      </fieldset>
      <div className={styles.botoes}>
        <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className={styles.primario} disabled={!valido}>Salvar leque</button>
      </div>
    </form>
  );
}
