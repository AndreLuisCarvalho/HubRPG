import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LUZES, MAX_ESCONDERIJOS, adicionarZona, alternarLigacao, apagarZona, editarZona, luzDe, moverPara, posicionar, vizinhasDe,
} from './furtividade';
import styles from './MapaFurtivo.module.scss';

/**
 * O campo do combate furtivo: zonas ligadas por caminhos, com as peças dentro.
 * O jogador só vê o que o grupo já visitou (o servidor manda só isso); zonas ainda desconhecidas são uma "?".
 * Fora do modo de edição: clicar numa peça abre a ficha rápida (ou escolhe o alvo); clicar numa zona ligada à de
 * quem age anda até lá. O mestre edita o mapa (zonas, luz, esconderijos, caminhos) e posiciona as peças.
 */
export default function MapaFurtivo({
  zonas, participantes, vez, mestre, encerrado = false, selecionado, ator, podeAndar, andando = null, onAndar, onMudar, onEscolher, avisos = null, inspecao = null, acoes = null,
}) {
  const area = useRef(null);
  const [vertical, setVertical] = useState(false);
  const [editando, setEditando] = useState(false);
  const [zonaAberta, setZonaAberta] = useState(null);   // zona selecionada no editor
  const [pecaId, setPecaId] = useState(null);           // peça escolhida para pôr numa zona (editor)

  // As camadas seguem o lado maior da área: na tela em pé o mapa desce, deitada ele vai para a direita
  useEffect(() => {
    const medir = () => {
      const r = area.current?.getBoundingClientRect();
      if (r) setVertical(r.height > r.width * 1.05);
    };
    medir();
    const obs = new ResizeObserver(medir);
    if (area.current) obs.observe(area.current);
    return () => obs.disconnect();
  }, []);

  const { pos, camadas, maior } = useMemo(() => posicionar(zonas, vertical), [zonas, vertical]);
  const larg = vertical ? Math.min(62, 92 / maior) : Math.min(30, 92 / camadas);
  const alt = vertical ? Math.min(26, 92 / camadas) : Math.min(44, 92 / maior);

  const pecasEm = (id) => participantes.filter((p) => p.zona === id);
  const soltas = participantes.filter((p) => !p.zona && !p.sombra);
  const editor = mestre && editando && !encerrado;
  const zonaSel = zonas.find((z) => z.id === zonaAberta) ?? null;

  const ligacoes = [];
  zonas.forEach((z) => vizinhasDe(zonas, z.id).forEach((v) => {
    if (z.id < v && pos[z.id] && pos[v]) ligacoes.push([z.id, v]);
  }));
  const daqui = ator?.zona;
  const alcance = new Set(podeAndar && daqui ? vizinhasDe(zonas, daqui) : []);

  function tocarZona(z) {
    if (editor) {
      if (pecaId) {
        onMudar((d) => moverPara(d, pecaId, z.id));
        setPecaId(null);
      } else {
        setZonaAberta((atual) => (atual === z.id ? null : z.id));
      }
      return;
    }
    if (alcance.has(z.id)) onAndar(z.id);
  }

  function tocarPeca(p, e) {
    e.stopPropagation();
    if (editor) setPecaId((atual) => (atual === p.id ? null : p.id));
    else onEscolher(p);
  }

  const nova = () => onMudar((d) => {
    const r = adicionarZona(d);
    setZonaAberta(r.zona.id);
    return r.dados;
  });

  const peca = (p) => (
    <button
      key={p.id}
      type="button"
      className={styles.peca}
      data-lado={p.lado}
      data-vez={p.id === vez || undefined}
      data-selecionado={p.id === selecionado || p.id === pecaId || undefined}
      data-caido={p.ver?.recursos?.find((r) => r.id === 'pv')?.atual === 0 || undefined}
      data-escondido={p.escondido != null || undefined}
      data-cacando={(mestre && p.cacando != null) || undefined}
      data-desconfiado={(mestre && p.cacando == null && p.desconfiado != null) || undefined}
      onClick={(e) => tocarPeca(p, e)}
      aria-label={`${editor ? 'Escolher' : 'Abrir'} ${p.ver.nome}${p.id === vez ? ', na vez' : ''}`}
      title={`${p.ver.nome}${p.escondido != null ? ' (escondido)' : ''}${mestre && p.cacando != null ? ' (caçando)' : ''}${mestre && p.cacando == null && p.desconfiado != null ? ' (desconfiado)' : ''}`}
    >
      {p.ver.imagem ? <img src={p.ver.imagem} alt="" /> : <b>{p.ver.nome.charAt(0)}</b>}
    </button>
  );

  return (
    <div className={styles.mapa} data-editor={editor || undefined}>
      {avisos}

      <div className={styles.barra}>
        {mestre && !encerrado && (
          <button type="button" className={styles.botao} data-ativo={editando || undefined} onClick={() => { setEditando((v) => !v); setPecaId(null); setZonaAberta(null); }}>
            {editando ? 'Pronto' : 'Editar mapa'}
          </button>
        )}
        {editor && <button type="button" className={styles.botao} onClick={nova}>+ Zona</button>}
        {!editor && andando && <p className={styles.dica}>{andando}</p>}
        {!editor && acoes}
        {editor && pecaId && <p className={styles.dica}>Toque na zona onde pôr a peça</p>}
      </div>

      <div className={styles.corpo}>
      <div ref={area} className={styles.area}>
        <svg className={styles.caminhos} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {ligacoes.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={pos[a].x * 100} y1={pos[a].y * 100} x2={pos[b].x * 100} y2={pos[b].y * 100}
              data-alcance={(daqui === a && alcance.has(b)) || (daqui === b && alcance.has(a)) || undefined}
            />
          ))}
        </svg>

        {zonas.map((z) => {
          const p = pos[z.id];
          if (!p) return null;
          const dentro = pecasEm(z.id);
          const luz = luzDe(z);
          return (
            <div
              key={z.id}
              className={styles.zona}
              role="button"
              tabIndex={0}
              data-luz={z.desconhecida ? undefined : luz.id}
              data-desconhecida={z.desconhecida || undefined}
              data-alcance={alcance.has(z.id) || undefined}
              data-aqui={(dentro.some((x) => x.id === ator?.id)) || undefined}
              data-aberta={z.id === zonaAberta || undefined}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${larg}%`, height: `${alt}%` }}
              onClick={() => tocarZona(z)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocarZona(z); } }}
              aria-label={z.desconhecida ? 'Zona desconhecida' : `${z.nome}, ${luz.rotulo}${z.esconderijos ? `, ${z.esconderijos} esconderijo${z.esconderijos > 1 ? 's' : ''}` : ''}`}
            >
              {z.desconhecida ? (
                <span className={styles.misterio}>?</span>
              ) : (
                <>
                  <span className={styles.cabeca}>
                    <b>{z.nome}</b>
                    <small>{luz.rotulo}</small>
                  </span>
                  {z.esconderijos > 0 && (
                    <span className={styles.esconderijos} title={`${z.esconderijos} esconderijo${z.esconderijos > 1 ? 's' : ''}`}>
                      {Array.from({ length: z.esconderijos }, (_, i) => <i key={i} />)}
                    </span>
                  )}
                  <span className={styles.pecas}>{dentro.map(peca)}</span>
                </>
              )}
            </div>
          );
        })}

        {!zonas.length && <p className={styles.vazio}>{mestre ? 'Nenhuma zona ainda. Toque em Editar mapa.' : 'O mestre ainda não montou o local.'}</p>}
      </div>

      {editor && (
        <div className={styles.editor}>
          {soltas.length > 0 && (
            <div className={styles.soltas}>
              <small>Sem zona</small>
              {soltas.map(peca)}
            </div>
          )}
          {zonaSel && !zonaSel.desconhecida ? (
            <div className={styles.ficha}>
              <input
                className={styles.nome}
                value={zonaSel.nome}
                maxLength={40}
                onChange={(e) => onMudar((d) => editarZona(d, zonaSel.id, { nome: e.target.value }))}
                aria-label="Nome da zona"
              />
              <div className={styles.grupo} role="radiogroup" aria-label="Luz da zona">
                {LUZES.map((l) => (
                  <button key={l.id} type="button" role="radio" aria-checked={zonaSel.luz === l.id} data-luz={l.id} title={l.dica} onClick={() => onMudar((d) => editarZona(d, zonaSel.id, { luz: l.id }))}>{l.rotulo}</button>
                ))}
              </div>
              <div className={styles.contador}>
                <small>Esconderijos</small>
                <button type="button" aria-label="Menos um esconderijo" disabled={!zonaSel.esconderijos} onClick={() => onMudar((d) => editarZona(d, zonaSel.id, { esconderijos: zonaSel.esconderijos - 1 }))}>−</button>
                <b>{zonaSel.esconderijos}</b>
                <button type="button" aria-label="Mais um esconderijo" disabled={zonaSel.esconderijos >= MAX_ESCONDERIJOS} onClick={() => onMudar((d) => editarZona(d, zonaSel.id, { esconderijos: zonaSel.esconderijos + 1 }))}>+</button>
              </div>
              {zonas.length > 1 && (
                <div className={styles.liga}>
                  <small>Caminho para</small>
                  {zonas.filter((o) => o.id !== zonaSel.id).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={vizinhasDe(zonas, zonaSel.id).includes(o.id)}
                      onClick={() => onMudar((d) => alternarLigacao(d, zonaSel.id, o.id))}
                    >
                      {o.nome}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className={styles.apagar} onClick={() => { const id = zonaSel.id; setZonaAberta(null); onMudar((d) => apagarZona(d, id)); }}>Apagar zona</button>
            </div>
          ) : (
            <p className={styles.dica}>{pecaId ? 'Toque na zona onde pôr a peça.' : 'Toque numa zona para editar, ou numa peça para movê-la.'}</p>
          )}
        </div>
      )}
      </div>

      {inspecao}
    </div>
  );
}
