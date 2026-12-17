import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CartaoDeMencao from './CartaoDeMencao';
import { chaveDeMencao, opcoesDeMencao, PADRAO_DE_MENCAO, rotuloDoTipo } from './mencoes';
import styles from './TextoDaMissao.module.scss';

/**
 * A missão escrita como um texto só. Digite @ para mencionar um mapa, ficha, item ou puzzle: vira uma etiqueta.
 * O valor guardado é texto puro, com `[[tipo:id]]` no lugar de cada etiqueta (ver mencoes.js).
 */
const ORDEM_DE_CATEGORIAS = ['Jogador', 'NPC', 'Monstro', 'Mapa', 'Item', 'Puzzle'];

export default function TextoDaMissao({ valor, onMudar, apoio, slotBotao, endereco }) {
  const opcoes = useMemo(() => opcoesDeMencao(apoio), [apoio]);
  const nomes = useMemo(() => new Map(opcoes.map((o) => [chaveDeMencao(o.tipo, o.id), o])), [opcoes]);
  const caixa = useRef(null);
  const ultimo = useRef(valor);
  const [busca, setBusca] = useState(null);   // { texto, indice, x, y } quando o menu do @ está aberto

  // Filtro por tipo no menu do @ (Todos, Jogador, NPC, Monstro, Mapa, Item, Puzzle)
  const filtro = busca?.filtro ?? '';
  const categorias = ORDEM_DE_CATEGORIAS.filter((c) => opcoes.some((o) => o.detalhe === c));
  const filtradas = busca
    ? opcoes
      .filter((o) => (!filtro || o.detalhe === filtro) && o.nome.toLowerCase().includes(busca.texto.toLowerCase()))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
    : [];
  const [cartao, setCartao] = useState(null);   // { tipo, id, ancora } ao clicar numa etiqueta
  const fecharCartao = useCallback(() => setCartao(null), []);
  const itemAtivo = useRef(null);
  useEffect(() => { itemAtivo.current?.scrollIntoView({ block: 'nearest' }); }, [busca?.indice, filtro]);

  function etiqueta(tipo, id) {
    const achada = nomes.get(chaveDeMencao(tipo, id));
    const el = document.createElement('span');
    el.contentEditable = 'false';
    el.dataset.tipo = tipo;
    el.dataset.id = String(id);
    el.className = styles.etiqueta;
    if (!achada) el.dataset.sumiu = 'true';
    const rotulo = document.createElement('small');
    rotulo.textContent = rotuloDoTipo(tipo);
    el.append(rotulo, achada?.nome ?? 'removido');
    return el;
  }

  // Texto guardado → conteúdo do editor (só quando o valor vem de fora, nunca a cada tecla)
  function desenhar(texto) {
    const raiz = caixa.current;
    raiz.replaceChildren();
    let fim = 0;
    for (const m of texto.matchAll(PADRAO_DE_MENCAO)) {
      if (m.index > fim) raiz.append(document.createTextNode(texto.slice(fim, m.index)));
      raiz.append(etiqueta(m[1], m[2]));
      fim = m.index + m[0].length;
    }
    if (fim < texto.length) raiz.append(document.createTextNode(texto.slice(fim)));
  }
  useEffect(() => { desenhar(valor); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // Os nomes chegam depois (carregam do servidor): refaz as etiquetas uma vez
  useEffect(() => { if (caixa.current && ultimo.current === valor) desenhar(valor); }, [nomes]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Editor → texto guardado
  function ler() {
    let saida = '';
    const ande = (no, primeiro) => {
      for (const filho of no.childNodes) {
        if (filho.nodeType === Node.TEXT_NODE) saida += filho.textContent;
        else if (filho.dataset?.tipo) saida += `[[${filho.dataset.tipo}:${filho.dataset.id}]]`;
        else if (filho.nodeName === 'BR') saida += '\n';
        else if (filho.nodeName === 'DIV' || filho.nodeName === 'P') {
          if (saida && !saida.endsWith('\n')) saida += '\n';
          ande(filho, false);
        } else ande(filho, false);
      }
      return primeiro;
    };
    ande(caixa.current, true);
    return saida.replace(/ /g, ' ');
  }

  function aoEditar() {
    const texto = ler();
    ultimo.current = texto;
    onMudar(texto);
    procurarArroba();
  }

  // Há um "@algo" logo antes do cursor?
  function procurarArroba() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed || !caixa.current.contains(sel.anchorNode) || sel.anchorNode.nodeType !== Node.TEXT_NODE) {
      setBusca(null);
      return;
    }
    const antes = sel.anchorNode.textContent.slice(0, sel.anchorOffset);
    const achou = /(^|\s)@([^\s@]{0,30})$/.exec(antes);
    if (!achou) { setBusca(null); return; }
    const r = sel.getRangeAt(0).cloneRange();
    const alvo = caixa.current.getBoundingClientRect();
    const ponto = r.getClientRects()[0] ?? alvo;
    // Menu fixo na janela: abre para baixo; se faltar espaço, abre para cima e encolhe a lista para caber
    const abaixo = window.innerHeight - ponto.bottom - 12;
    const acima = ponto.top - 12;
    const paraCima = abaixo < 220 && acima > abaixo;
    const espaco = paraCima ? acima : abaixo;
    setBusca((b) => ({
      filtro: b?.filtro ?? '', texto: achou[2], indice: 0,
      x: Math.max(8, Math.min(ponto.left, window.innerWidth - 256)),
      y: paraCima ? window.innerHeight - ponto.top + 4 : ponto.bottom + 4,
      paraCima,
      lista: Math.max(100, Math.min(260, espaco - 64)),
    }));
  }

  function escolher(o) {
    const sel = window.getSelection();
    const no = sel.anchorNode;
    if (!o || no?.nodeType !== Node.TEXT_NODE) return;
    const antes = no.textContent.slice(0, sel.anchorOffset);
    const achou = /@([^\s@]{0,30})$/.exec(antes);
    if (!achou) return;
    const r = document.createRange();
    r.setStart(no, sel.anchorOffset - achou[0].length);
    r.setEnd(no, sel.anchorOffset);
    r.deleteContents();
    const el = etiqueta(o.tipo, o.id);
    const espaco = document.createTextNode(' ');
    r.insertNode(espaco);
    r.insertNode(el);
    const depois = document.createRange();
    depois.setStartAfter(espaco);
    depois.collapse(true);
    sel.removeAllRanges();
    sel.addRange(depois);
    setBusca(null);
    aoEditar();
  }

  function aoTeclar(e) {
    if (!busca) return;
    if (e.key === 'Escape') { e.preventDefault(); setBusca(null); return; }
    if (!filtradas.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setBusca({ ...busca, indice: (busca.indice + 1) % filtradas.length }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setBusca({ ...busca, indice: (busca.indice + filtradas.length - 1) % filtradas.length }); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); escolher(filtradas[busca.indice]); }
    else if (e.key === 'Escape') { e.preventDefault(); setBusca(null); }
  }

  function colar(e) {
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  }

  function inserirArroba() {
    caixa.current.focus();
    document.execCommand('insertText', false, '@');
  }

  const dica = 'Digite @ no texto para ligar um mapa, ficha, item ou puzzle.';
  const botao = (
    <button type="button" className={styles.botaoArroba} title={dica} onMouseDown={(e) => e.preventDefault()} onClick={inserirArroba}>@ Mencionar</button>
  );
  // Na barra de cima da missão (slot) ou, sem slot, no próprio texto
  const botaoMencionar = slotBotao ? createPortal(botao, slotBotao) : <div className={styles.barra}>{botao}</div>;

  return (
    <div className={styles.texto}>
      {botaoMencionar}
      <div className={styles.janela}>
        <div
          ref={caixa}
          className={styles.editor}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Texto da missão"
          data-vazio={!valor || undefined}
          data-placeholder="Escreva a missão como quiser: o gancho, as cenas, quem os agentes encontram, o que descobrem…"
          onInput={aoEditar}
          onKeyDown={aoTeclar}
          onKeyUp={(e) => { if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) procurarArroba(); }}
          onClick={(e) => {
            const etiqueta = e.target.closest?.('[data-tipo]');
            if (etiqueta && !etiqueta.dataset.sumiu) {
              setBusca(null);
              setCartao({ tipo: etiqueta.dataset.tipo, id: Number(etiqueta.dataset.id), ancora: etiqueta.getBoundingClientRect() });
              return;
            }
            setCartao(null);
            procurarArroba();
          }}
          onPaste={colar}
        />
        {cartao && <CartaoDeMencao key={`${cartao.tipo}:${cartao.id}`} {...cartao} apoio={apoio} endereco={endereco} onFechar={fecharCartao} />}
        {busca && (
          <div className={styles.menu} style={{ left: busca.x, ...(busca.paraCima ? { bottom: busca.y } : { top: busca.y }) }}>
            {categorias.length > 1 && (
              <div className={styles.filtros} role="group" aria-label="Filtrar por tipo">
                {['', ...categorias].map((c) => (
                  <button
                    key={c || 'todos'}
                    type="button"
                    aria-pressed={filtro === c}
                    onMouseDown={(e) => { e.preventDefault(); setBusca((b) => b && { ...b, filtro: c, indice: 0 }); }}
                  >
                    {c || 'Todos'}
                  </button>
                ))}
              </div>
            )}
            <ul className={styles.itens} role="listbox" aria-label="Mencionar" style={{ maxHeight: busca.lista }}>
              {filtradas.length === 0 && <li className={styles.nada}>Nada com “{busca.texto}”</li>}
              {filtradas.map((o, n) => (
                <li key={chaveDeMencao(o.tipo, o.id)} role="option" aria-selected={n === busca.indice} ref={n === busca.indice ? itemAtivo : undefined}>
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); escolher(o); }}>
                    <small>{o.detalhe}</small>{o.nome}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
