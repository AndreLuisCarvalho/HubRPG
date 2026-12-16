import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { chaveDeMencao, mencoesDoTexto, opcoesDeMencao } from './mencoes';
import { novoId } from './missao';
import styles from './QuadroDaMissao.module.scss';

/**
 * O quadro de investigação da missão: cada coisa mencionada no texto vira um cartão, e você solta cartões
 * próprios (cena, pista, segredo, anotação). Arraste para mover; arraste o ponto de um cartão até outro para ligar.
 *   d.quadro = { soltos: [{ id, tipo, texto }], fios: [{ id, de, para, rotulo }], pos: { [chave]: { x, y } } }
 *   chave do cartão: "ficha:12" (menção) ou "solto:abc123"
 */
const LARGURA = 160;
const ALTURA = 64;
const TAMANHO = { l: 1800, a: 1100 };

const TIPOS_SOLTOS = [
  { id: 'cena', rotulo: 'Cena' },
  { id: 'pista', rotulo: 'Pista' },
  { id: 'segredo', rotulo: 'Segredo' },
  { id: 'nota', rotulo: 'Anotação' },
];

const ROTA = { mapa: 'mapas', item: 'itens', puzzle: 'puzzles' };

const quadroCompleto = (q = {}) => ({ soltos: [], fios: [], pos: {}, ...q });

/** A corda cai um pouco no meio, como um barbante pendurado entre dois pregos */
const folga = (a, b) => Math.min(70, 14 + Math.hypot(b.x - a.x, b.y - a.y) * 0.12);
const cordaEntre = (a, b) => `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + folga(a, b) * 2} ${b.x} ${b.y}`;
/** Altura do meio da curva, onde fica o rótulo */
const pontaDaCorda = (a, b) => (a.y + b.y) / 2 + folga(a, b);

export default function QuadroDaMissao({ d, mudar, apoio, campanha }) {
  const quadro = quadroCompleto(d.quadro);
  const [arrasto, setArrasto] = useState(null);     // { chave, x, y }
  const [ligando, setLigando] = useState(null);     // { de, x, y }
  const [aberto, setAberto] = useState(null);       // chave do cartão com o resumo aberto
  const [fio, setFio] = useState(null);             // id do fio selecionado
  const mesa = useRef(null);
  const rolagem = useRef(null);
  // Quantos cartões cabem lado a lado na parte visível (a grade nova não passa da borda direita)
  const [colunas, setColunas] = useState(5);
  useEffect(() => {
    const el = rolagem.current;
    if (!el) return undefined;
    const medir = () => setColunas(Math.max(1, Math.floor((el.clientWidth - 30) / (LARGURA + 40))));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const opcoes = useMemo(() => opcoesDeMencao(apoio), [apoio]);
  const porChave = useMemo(() => new Map(opcoes.map((o) => [chaveDeMencao(o.tipo, o.id), o])), [opcoes]);

  // Os cartões: as menções do texto (que existem) e os soltos
  const cartoes = useMemo(() => {
    const doTexto = mencoesDoTexto(d.texto)
      .map((m) => ({ chave: chaveDeMencao(m.tipo, m.id), ...m, nome: porChave.get(chaveDeMencao(m.tipo, m.id))?.nome, detalhe: porChave.get(chaveDeMencao(m.tipo, m.id))?.detalhe }))
      .filter((c) => c.nome);
    const soltos = quadro.soltos.map((s) => ({ chave: `solto:${s.id}`, tipo: s.tipo, id: s.id, nome: s.texto, solto: true, detalhe: TIPOS_SOLTOS.find((t) => t.id === s.tipo)?.rotulo }));
    return [...doTexto, ...soltos];
  }, [d.texto, porChave, quadro.soltos]);

  // Quem ainda não tem lugar vai para uma grade, sem sobrepor
  const lugares = useMemo(() => {
    const r = {};
    let n = 0;
    for (const c of cartoes) {
      const p = quadro.pos[c.chave];
      if (p) { r[c.chave] = p; continue; }
      r[c.chave] = { x: 30 + (n % colunas) * (LARGURA + 40), y: 30 + Math.floor(n / colunas) * (ALTURA + 50) };
      n += 1;
    }
    return r;
  }, [cartoes, quadro.pos, colunas]);

  const onde = (chave) => (arrasto?.chave === chave ? arrasto : lugares[chave]);
  const centro = (chave) => { const p = onde(chave); return p && { x: p.x + LARGURA / 2, y: p.y + ALTURA / 2 }; };
  const ponto = (e) => { const r = mesa.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const atualizar = (fn) => mudar((x) => ({ ...x, quadro: fn(quadroCompleto(x.quadro)) }));

  /* ---- mover cartões ---- */
  function comecarArrasto(e, chave) {
    if (e.target.closest('button, input, textarea')) return;
    const p = ponto(e);
    const base = lugares[chave];
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrasto({ chave, x: base.x, y: base.y, dx: p.x - base.x, dy: p.y - base.y, moveu: false });
  }
  function moverArrasto(e) {
    if (!arrasto) return;
    const p = ponto(e);
    setArrasto((a) => ({
      ...a,
      x: Math.min(TAMANHO.l - LARGURA, Math.max(0, p.x - a.dx)),
      y: Math.min(TAMANHO.a - ALTURA, Math.max(0, p.y - a.dy)),
      moveu: a.moveu || Math.abs(p.x - a.dx - lugares[a.chave].x) > 4 || Math.abs(p.y - a.dy - lugares[a.chave].y) > 4,
    }));
  }
  function soltarArrasto() {
    if (!arrasto) return;
    const { chave, x, y, moveu } = arrasto;
    setArrasto(null);
    if (!moveu) { setAberto((a) => (a === chave ? null : chave)); setFio(null); return; }
    atualizar((q) => ({ ...q, pos: { ...q.pos, [chave]: { x: Math.round(x), y: Math.round(y) } } }));
  }

  /* ---- ligar cartões ---- */
  function comecarFio(e, chave) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = ponto(e);
    setLigando({ de: chave, ...p });
  }
  function moverFio(e) { if (ligando) setLigando({ ...ligando, ...ponto(e) }); }
  function soltarFio(e) {
    if (!ligando) return;
    const alvo = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-cartao]')?.dataset.cartao;
    const { de } = ligando;
    setLigando(null);
    if (!alvo || alvo === de) return;
    if (quadro.fios.some((f) => (f.de === de && f.para === alvo) || (f.de === alvo && f.para === de))) return;
    const id = novoId();
    atualizar((q) => ({ ...q, fios: [...q.fios, { id, de, para: alvo, rotulo: '' }] }));
    setFio(id);
  }

  const vivos = new Set(cartoes.map((c) => c.chave));
  const fiosVisiveis = quadro.fios.filter((f) => vivos.has(f.de) && vivos.has(f.para));
  const fioAtual = fiosVisiveis.find((f) => f.id === fio);
  const cartaoAberto = cartoes.find((c) => c.chave === aberto);

  function criarSolto(tipo) {
    const id = novoId();
    atualizar((q) => ({ ...q, soltos: [...q.soltos, { id, tipo, texto: '' }] }));
    setAberto(`solto:${id}`);
  }
  const mudarSolto = (id, texto) => atualizar((q) => ({ ...q, soltos: q.soltos.map((s) => (s.id === id ? { ...s, texto } : s)) }));
  function apagarSolto(id) {
    atualizar((q) => ({ ...q, soltos: q.soltos.filter((s) => s.id !== id), fios: q.fios.filter((f) => f.de !== `solto:${id}` && f.para !== `solto:${id}`) }));
    setAberto(null);
  }

  return (
    <div className={styles.quadro}>
      <div className={styles.barra}>
        <span>Novo cartão</span>
        {TIPOS_SOLTOS.map((t) => (
          <button key={t.id} type="button" data-tipo={t.id} onClick={() => criarSolto(t.id)}>+ {t.rotulo}</button>
        ))}
        <small>Mencione algo no texto com @ e ele aparece aqui. Arraste o ponto de um cartão até outro para ligar.</small>
      </div>

      {fioAtual && (
        <div className={styles.painel} role="group" aria-label="Fio selecionado">
          <label>
            <span>O que liga estes dois cartões</span>
            <input
              value={fioAtual.rotulo}
              maxLength={40}
              placeholder="Ex.: esconde, leva a, revela…"
              onChange={(e) => atualizar((q) => ({ ...q, fios: q.fios.map((f) => (f.id === fioAtual.id ? { ...f, rotulo: e.target.value } : f)) }))}
            />
          </label>
          <button type="button" onClick={() => { atualizar((q) => ({ ...q, fios: q.fios.filter((f) => f.id !== fioAtual.id) })); setFio(null); }}>Apagar fio</button>
          <button type="button" onClick={() => setFio(null)}>Fechar</button>
        </div>
      )}

      {cartaoAberto && (
        <div className={styles.painel} role="group" aria-label="Cartão selecionado">
          {cartaoAberto.solto ? (
            <>
              <label>
                <span>{cartaoAberto.detalhe}</span>
                <textarea
                  rows={3}
                  value={quadro.soltos.find((s) => s.id === cartaoAberto.id)?.texto ?? ''}
                  maxLength={400}
                  autoFocus
                  placeholder="Escreva aqui"
                  onChange={(e) => mudarSolto(cartaoAberto.id, e.target.value)}
                />
              </label>
              <button type="button" onClick={() => apagarSolto(cartaoAberto.id)}>Apagar cartão</button>
            </>
          ) : (
            <Resumo c={cartaoAberto} apoio={apoio} campanha={campanha} />
          )}
          <button type="button" onClick={() => setAberto(null)}>Fechar</button>
        </div>
      )}

      <div ref={rolagem} className={styles.rolagem}>
        <div ref={mesa} className={styles.mesa} style={{ width: TAMANHO.l, height: TAMANHO.a }} onPointerMove={(e) => { moverArrasto(e); moverFio(e); }}>
          <svg className={styles.fios} width={TAMANHO.l} height={TAMANHO.a} aria-hidden="true">
            {fiosVisiveis.map((f) => {
              const a = centro(f.de);
              const b = centro(f.para);
              return (
                <g key={f.id} data-ativo={f.id === fio || undefined}>
                  <path className={styles.corda} d={cordaEntre(a, b)} />
                  <path className={styles.torcido} d={cordaEntre(a, b)} />
                  <path className={styles.grosso} d={cordaEntre(a, b)} onClick={() => { setFio(f.id); setAberto(null); }} />
                  {f.rotulo && <text x={(a.x + b.x) / 2} y={pontaDaCorda(a, b) - 6} textAnchor="middle">{f.rotulo}</text>}
                </g>
              );
            })}
            {ligando && <path className={styles.provisorio} d={cordaEntre(centro(ligando.de), ligando)} />}
          </svg>

          {cartoes.length === 0 && <p className={styles.vazio}>Nada aqui ainda. Escreva no Texto e mencione com @, ou crie um cartão acima.</p>}

          {cartoes.map((c) => {
            const p = onde(c.chave);
            return (
              <div
                key={c.chave}
                className={styles.cartao}
                data-tipo={c.tipo}
                data-cartao={c.chave}
                data-aberto={c.chave === aberto || undefined}
                style={{ left: p.x, top: p.y, width: LARGURA, height: ALTURA }}
                onPointerDown={(e) => comecarArrasto(e, c.chave)}
                onPointerUp={soltarArrasto}
                onPointerCancel={soltarArrasto}
              >
                <small>{c.detalhe}</small>
                <b>{c.nome || (c.solto ? 'Sem texto' : '')}</b>
                <button
                  type="button"
                  className={styles.ponto}
                  aria-label={`Ligar ${c.nome || 'cartão'} a outro cartão`}
                  onPointerDown={(e) => comecarFio(e, c.chave)}
                  onPointerMove={moverFio}
                  onPointerUp={soltarFio}
                  onPointerCancel={() => setLigando(null)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Resumo({ c, apoio, campanha }) {
  const ficha = c.tipo === 'ficha' ? apoio.fichas.find((f) => f.id === c.id) : null;
  const endereco = `/campanha/${campanha.endereco}`;
  const destino = c.tipo === 'ficha' ? `${endereco}/fichas/${c.id}` : `${endereco}/${ROTA[c.tipo]}`;
  return (
    <div className={styles.resumo}>
      {ficha?.imagem && <img src={ficha.imagem} alt="" />}
      <div>
        <small>{c.detalhe}</small>
        <b>{c.nome}</b>
        <Link to={destino}>Abrir página completa</Link>
      </div>
    </div>
  );
}
