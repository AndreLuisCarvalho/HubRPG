import { useRef, useState } from 'react';
import styles from './Lousa.module.scss';

const LARGURA = 1800;
const ALTURA = 1100;
const LARGURA_CARTAO = 190;
const ALTURA_CARTAO = 130;   // só para o centro do clique; o cartão cresce com o texto

// Sem posição salva, o cartão cai numa grade (sempre o mesmo lugar para o mesmo índice)
const lugarPadrao = (i) => ({ x: 30 + (i % 7) * 235, y: 40 + Math.floor(i / 7) * 200 });
const dentro = (v, max) => Math.round(Math.min(Math.max(v, 0), max));

// Um giro de leve em cada papel (sempre o mesmo para a mesma chave)
function giro(chave) {
  let h = 0;
  for (const c of String(chave)) h = (h * 31 + c.charCodeAt(0)) % 997;
  return ((h % 7) - 3) * 0.7;
}

/**
 * A lousa de cortiça (um quadro só):
 *  - clicar num espaço vazio abre um post-it ali mesmo para escrever (Enter guarda, Esc cancela);
 *  - arrastar um post-it o move; tocar na tachinha de um e na de outro liga os dois com um fio;
 *  - tocar no fio solta; duplo clique na minha nota edita.
 * itens: [{ chave, tipo: 'pista' | 'nota', texto, selo, rodape, minha, doMestre, podeApagar }]
 */
export default function Lousa({ itens, mural, onCriar, onMover, onLigar, onSoltarFio, onEditar, onGuardar, onApagar }) {
  const quadro = useRef(null);
  const [rascunho, setRascunho] = useState(null);   // { x, y, texto }
  const [arrasto, setArrasto] = useState(null);     // { chave, x, y }
  const [tacha, setTacha] = useState(null);         // chave da tachinha escolhida para ligar
  const [editando, setEditando] = useState(null);   // { chave, texto }
  const saindo = useRef(false);                     // Esc ou Enter já resolveram: o blur não repete

  const posicao = (item, i) => {
    if (arrasto?.chave === item.chave) return arrasto;
    return mural.posicoes[item.chave] ?? lugarPadrao(i);
  };
  const lugares = Object.fromEntries(itens.map((it, i) => [it.chave, posicao(it, i)]));

  function clicouNoQuadro(e) {
    if (e.target !== e.currentTarget) return;
    if (tacha) { setTacha(null); return; }
    if (rascunho) return;   // o blur do rascunho aberto cuida de guardar
    const caixa = quadro.current.getBoundingClientRect();
    saindo.current = false;
    setRascunho({
      x: dentro(e.clientX - caixa.left - LARGURA_CARTAO / 2, LARGURA - LARGURA_CARTAO),
      y: dentro(e.clientY - caixa.top - ALTURA_CARTAO / 3, ALTURA - ALTURA_CARTAO),
      texto: '',
    });
  }

  function terminarRascunho(cancelar = false) {
    if (saindo.current) return;
    saindo.current = true;
    const atual = rascunho;
    setRascunho(null);
    if (!cancelar && atual?.texto.trim()) onCriar(atual.x, atual.y, atual.texto.trim());
  }

  function terminarEdicao(cancelar = false) {
    if (saindo.current) return;
    saindo.current = true;
    const atual = editando;
    setEditando(null);
    const item = itens.find((i) => i.chave === atual?.chave);
    if (!cancelar && item && atual.texto.trim() && atual.texto.trim() !== item.texto) onEditar(item, atual.texto.trim());
  }

  const aoDigitar = (terminar) => (e) => {
    if (e.key === 'Escape') { e.preventDefault(); terminar(true); }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); terminar(false); }
  };

  /* ---------- Arrastar ---------- */
  function comecarArrasto(e, item, i) {
    if (e.target.closest('button, textarea') || e.button > 0) return;
    const { x, y } = lugares[item.chave];
    const inicio = { px: e.clientX, py: e.clientY, x, y, moveu: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sem captura, o arrasto ainda segue pelos eventos do papel */ }
    e.currentTarget.dataset.arrastando = '1';
    e.currentTarget._arrasto = inicio;
  }

  function arrastando(e, item) {
    const a = e.currentTarget._arrasto;
    if (!a) return;
    const dx = e.clientX - a.px;
    const dy = e.clientY - a.py;
    if (!a.moveu && Math.hypot(dx, dy) < 4) return;
    a.moveu = true;
    a.ultimo = { chave: item.chave, x: dentro(a.x + dx, LARGURA - LARGURA_CARTAO), y: dentro(a.y + dy, ALTURA - 40) };
    setArrasto(a.ultimo);
  }

  function soltou(e, item) {
    const a = e.currentTarget._arrasto;
    e.currentTarget._arrasto = null;
    delete e.currentTarget.dataset.arrastando;
    if (a?.moveu && a.ultimo) onMover(item.chave, a.ultimo.x, a.ultimo.y);
    setArrasto(null);
  }

  /* ---------- Fios ---------- */
  function tocouNaTacha(chave) {
    if (!tacha) return setTacha(chave);
    if (tacha === chave) return setTacha(null);
    onLigar(tacha, chave);
    setTacha(null);
  }

  const fios = mural.fios.filter((f) => lugares[f.de] && lugares[f.para]);
  const pino = (chave) => ({ x: lugares[chave].x + LARGURA_CARTAO / 2, y: lugares[chave].y });

  return (
    <div className={styles.lousa}>
      <div
        ref={quadro}
        className={styles.quadro}
        style={{ width: LARGURA, height: ALTURA }}
        onClick={clicouNoQuadro}
        role="application"
        aria-label="Lousa de investigação. Clique num espaço vazio para escrever uma nota."
      >
        <svg className={styles.fios} width={LARGURA} height={ALTURA} aria-hidden="true">
          {fios.map((f) => {
            const a = pino(f.de);
            const b = pino(f.para);
            return (
              <g key={f.id}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={styles.fio} />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={styles.fioToque} onClick={() => onSoltarFio(f)}>
                  <title>Tocar para soltar o fio</title>
                </line>
              </g>
            );
          })}
        </svg>

        {itens.map((item, i) => {
          const { x, y } = lugares[item.chave];
          const emEdicao = editando?.chave === item.chave;
          return (
            <article
              key={item.chave}
              className={styles.cartao}
              data-tipo={item.tipo}
              data-mestre={item.doMestre || undefined}
              data-arrastando={arrasto?.chave === item.chave || undefined}
              style={{ left: x, top: y, '--giro': `${giro(item.chave)}deg` }}
              onPointerDown={(e) => comecarArrasto(e, item, i)}
              onPointerMove={(e) => arrastando(e, item)}
              onPointerUp={(e) => soltou(e, item)}
              onPointerCancel={(e) => soltou(e, item)}
              onDoubleClick={() => { if (item.minha && item.tipo === 'nota') { saindo.current = false; setEditando({ chave: item.chave, texto: item.texto }); } }}
            >
              <button
                type="button"
                className={styles.tacha}
                aria-pressed={tacha === item.chave}
                aria-label="Tachinha: tocar aqui e na de outro papel liga os dois com um fio"
                onClick={() => tocouNaTacha(item.chave)}
              />
              {item.selo && <b className={styles.selo}>{item.selo}</b>}
              {emEdicao ? (
                <textarea
                  autoFocus
                  value={editando.texto}
                  maxLength={300}
                  onChange={(e) => setEditando({ ...editando, texto: e.target.value })}
                  onKeyDown={aoDigitar(terminarEdicao)}
                  onBlur={() => terminarEdicao(false)}
                  aria-label="Editar a nota"
                />
              ) : <p>{item.texto}</p>}
              {item.rodape && <small>{item.rodape}</small>}
              <div className={styles.acoes}>
                {item.minha && item.tipo === 'nota' && !emEdicao && (
                  <>
                    <button type="button" onClick={() => { saindo.current = false; setEditando({ chave: item.chave, texto: item.texto }); }} aria-label="Editar a nota" title="Editar">✎</button>
                    <button type="button" onClick={() => onGuardar(item)} title="Tirar da lousa e guardar só para você">Só eu</button>
                  </>
                )}
                {item.podeApagar && <button type="button" onClick={() => onApagar(item)} aria-label="Tirar da lousa" title="Tirar da lousa">✕</button>}
              </div>
            </article>
          );
        })}

        {rascunho && (
          <article className={styles.cartao} data-tipo="nota" data-rascunho style={{ left: rascunho.x, top: rascunho.y, '--giro': '0deg' }}>
            <i className={styles.tacha} aria-hidden="true" />
            <textarea
              autoFocus
              value={rascunho.texto}
              maxLength={300}
              placeholder="Escreva aqui…"
              onChange={(e) => setRascunho({ ...rascunho, texto: e.target.value })}
              onKeyDown={aoDigitar(terminarRascunho)}
              onBlur={() => terminarRascunho(false)}
              aria-label="Nova nota"
            />
            <small>Enter guarda · Esc cancela</small>
          </article>
        )}

        {itens.length === 0 && !rascunho && <p className={styles.dica}>Clique em qualquer lugar do quadro para escrever uma nota.</p>}
      </div>
    </div>
  );
}
