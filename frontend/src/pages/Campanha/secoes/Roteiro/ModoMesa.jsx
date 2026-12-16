import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../../services/api';
import { PERICIAS } from '../../../../sistemas/ordemParanormal/modelo';
import Modal from '../../../../components/Modal/Modal';
import BackupDrive from '../../../../backup/BackupDrive';
import { useConta } from '../../../../conta/conta';
import EncerrarMapas from '../Sessoes/EncerrarMapas';
import { dadosCompletos, novoId } from './missao';
import { agoraLocal, rascunhoDaSessao } from './resumoDaMesa';
import styles from './ModoMesa.module.scss';

const NOME_PERICIA = Object.fromEntries(PERICIAS.map((p) => [p.id, p.nome]));

/**
 * Modo mesa (o mestre, durante a sessão): a missão enxuta para jogar. À esquerda as cenas (a atual
 * em destaque), no meio a cena atual com quem está lá e as pistas para marcar como encontradas, à
 * direita as notas rápidas. O que é marcado fica em missao.dados.mesa = { cenaAtual, encontradas, notas }
 * — as pistas encontradas aparecem para os jogadores no quadro de Investigação.
 */
export default function ModoMesa({ campanhaId, missao, fichas, onSalva, onSair, onErro, onSessaoCriada }) {
  const [d, setD] = useState(() => {
    const base = dadosCompletos(missao.dados);
    return { ...base, mesa: { cenaAtual: base.cenas[0]?.id ?? null, encontradas: [], notas: [], jaAchadas: [], ...base.mesa } };
  });
  const [nota, setNota] = useState('');
  const [encerrando, setEncerrando] = useState(null);   // o rascunho da sessão (o modal aberto)
  const [salvandoSessao, setSalvandoSessao] = useState(false);
  // Depois de salvar a sessão: encerrar os mapas dela (os das cenas da missão)
  const [mapasDaSessao, setMapasDaSessao] = useState(null);   // { sessao, mapas }
  // O dono do site ganha o lembrete de backup depois de encerrar a sessão
  const { usuario } = useConta();
  const [lembrarBackup, setLembrarBackup] = useState(false);
  const temporizador = useRef(null);
  const pendente = useRef(null);
  // Puzzles ligados às cenas desta missão (atalho: abrir e liberar)
  const [puzzles, setPuzzles] = useState([]);
  useEffect(() => {
    api.listarPuzzles(campanhaId)
      .then((lista) => setPuzzles(lista.filter((p) => p.dados.ligacao?.missaoId === missao.id)))
      .catch(() => {});
  }, [campanhaId, missao.id]);
  // Música da cena: toca para todos (as playlists ficam no painel "Música" da campanha)
  const [playlists, setPlaylists] = useState([]);
  useEffect(() => { api.musica(campanhaId).then((m) => setPlaylists(m.lista ?? [])).catch(() => {}); }, [campanhaId, missao.id]);
  async function tocarMusica(lista) {
    try {
      await api.salvarMusica(campanhaId, { atual: { uri: lista.uri, estado: 'tocando' } });
      setMusicaTocada(lista.id);
    } catch (falha) {
      onErro(falha.message);
    }
  }
  const [musicaTocada, setMusicaTocada] = useState(null);
  async function liberarPuzzle(p) {
    try {
      const salvo = await api.atualizarPuzzle(p.id, { dados: { ...p.dados, liberado: !p.dados.liberado } });
      setPuzzles((lista) => lista.map((x) => (x.id === salvo.id ? salvo : x)));
    } catch (falha) {
      onErro(falha.message);
    }
  }

  // Leques de itens ligados às cenas desta missão (atalho: liberar as cartas e abrir o leque)
  const [leques, setLeques] = useState([]);
  const [itensDosLeques, setItensDosLeques] = useState([]);
  useEffect(() => {
    Promise.all([api.listarLeques(campanhaId), api.listarItens(campanhaId)])
      .then(([l, i]) => {
        const daMissao = l.filter((x) => x.dados.cena?.missaoId === missao.id);
        setLeques(daMissao);
        setItensDosLeques(i.filter((item) => daMissao.some((x) => x.id === item.dados.lequeId)));
      })
      .catch(() => {});
  }, [campanhaId, missao.id]);
  async function liberarLeque(leque, liberar) {
    try {
      const doLeque = itensDosLeques.filter((i) => i.dados.lequeId === leque.id && Boolean(i.dados.liberado) !== liberar);
      const salvos = await Promise.all(doLeque.map((i) => api.atualizarItem(i.id, { ...i, dados: { ...i.dados, liberado: liberar } })));
      setItensDosLeques((lista) => lista.map((i) => salvos.find((s) => s.id === i.id) ?? i));
    } catch (falha) {
      onErro(falha.message);
    }
  }

  function gravar() {
    const p = pendente.current;
    if (!p) return;
    pendente.current = null;
    api.atualizarMissao(missao.id, { dados: p }).then(onSalva).catch((e) => onErro(`Não foi possível salvar: ${e.message}`));
  }
  useEffect(() => () => { clearTimeout(temporizador.current); gravar(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // Marcar uma pista salva logo (os jogadores veem no quadro); o resto espera um pouco
  const mudarMesa = (fn, rapido = false) => setD((atual) => {
    const novo = { ...atual, mesa: fn(atual.mesa) };
    pendente.current = novo;
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(gravar, rapido ? 150 : 600);
    return novo;
  });

  const porFicha = Object.fromEntries(fichas.map((f) => [f.id, f]));
  const npcDe = Object.fromEntries(d.npcs.map((n) => [n.fichaId, n]));
  const cena = d.cenas.find((c) => c.id === d.mesa.cenaAtual) ?? null;
  const encontradas = new Set(d.mesa.encontradas);
  const pistasDaCena = d.pistas.filter((p) => p.cenaId === cena?.id);
  const montados = d.confrontos.filter((c) => c.combateId);
  const combatesDaCena = montados.filter((c) => c.cenaId === cena?.id);
  const puzzlesDaCena = puzzles.filter((p) => cena && String(p.dados.ligacao?.cenaId) === String(cena.id));
  const lequesDaCena = leques.filter((l) => cena && String(l.dados.cena?.cenaId) === String(cena.id));
  const pistasSoltas =d.pistas.filter((p) => !d.cenas.some((c) => c.id === p.cenaId));
  const totalAchadas = d.pistas.filter((p) => encontradas.has(p.id)).length;

  const alternarPista = (id) => mudarMesa((m) => ({
    ...m,
    encontradas: m.encontradas.includes(id) ? m.encontradas.filter((x) => x !== id) : [...m.encontradas, id],
  }), true);

  function anotar(e) {
    e.preventDefault();
    const texto = nota.trim();
    if (!texto) return;
    const quando = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    mudarMesa((m) => ({ ...m, notas: [...m.notas, { id: novoId(), texto, quando, cenaId: m.cenaAtual }] }));
    setNota('');
  }

  // Encerrar sessão: grava a sessão em Sessões, liga à missão e zera as notas (as pistas achadas
  // continuam marcadas — o mural dos jogadores não perde nada —, mas não entram no próximo resumo)
  async function salvarSessao(e) {
    e.preventDefault();
    setSalvandoSessao(true);
    try {
      // A sessão já nasce ligada aos mapas das cenas da missão (os que ainda existem)
      const mapas = await api.listarMapas(campanhaId).catch(() => []);
      const ids = [...new Set(d.cenas.map((c) => c.mapaId).filter(Boolean))].filter((id) => mapas.some((m) => m.id === id));
      const sessao = await api.criarSessao(campanhaId, {
        titulo: encerrando.titulo.trim(),
        data: agoraLocal(),
        resumo: encerrando.resumo.trim(),
        notas_mestre: encerrando.notas_mestre.trim(),
        mapas: JSON.stringify(ids),
      });
      setD((atual) => {
        const novo = {
          ...atual,
          sessoes: atual.sessoes.includes(sessao.id) ? atual.sessoes : [...atual.sessoes, sessao.id],
          mesa: { ...atual.mesa, notas: [], jaAchadas: [...atual.mesa.encontradas] },
        };
        pendente.current = novo;
        clearTimeout(temporizador.current);
        temporizador.current = setTimeout(gravar, 0);
        return novo;
      });
      onSessaoCriada?.(sessao);
      setEncerrando(null);
      setLembrarBackup(Boolean(usuario.dono));
      if (ids.length) setMapasDaSessao({ sessao, mapas });
    } catch (falha) {
      onErro(`Não foi possível salvar a sessão: ${falha.message}`);
    } finally {
      setSalvandoSessao(false);
    }
  }

  const pista = (p) => (
    <li key={p.id} data-achada={encontradas.has(p.id) || undefined}>
      <label>
        <input type="checkbox" checked={encontradas.has(p.id)} onChange={() => alternarPista(p.id)} />
        <span>
          {p.texto || 'Pista sem texto'}
          {p.pericia && <small>{NOME_PERICIA[p.pericia] ?? p.pericia}{p.dt ? ` · DT ${p.dt}` : ''}</small>}
        </span>
      </label>
    </li>
  );

  return (
    <div className={styles.mesa}>
      <header className={styles.topo}>
        {/* Ao sair, a lista já recebe o que foi marcado (o editor abre com os dados novos) */}
        <button type="button" className={styles.sair} onClick={() => { gravar(); onSalva({ ...missao, dados: d }); onSair(); }}>← Roteiro</button>
        <div>
          <small>Modo mesa</small>
          <b>{missao.nome}</b>
        </div>
        <span className={styles.placar} title="Pistas encontradas">{totalAchadas}/{d.pistas.length} pistas</span>
        {/* Um botão para cada combate montado */}
        {montados.map((c, n) => (
          <Link key={c.id} to={`../combate?abrir=${c.combateId}`} className={styles.combate} title={c.tatica || undefined}>
            ✸ {c.nome || `Combate ${n + 1}`}
          </Link>
        ))}
        <button type="button" className={styles.encerrar} onClick={() => setEncerrando(rascunhoDaSessao(missao, d))} title="Gerar o resumo da sessão e salvar em Sessões">
          ■ Encerrar sessão
        </button>
      </header>

      <Modal aberto={Boolean(encerrando)} onFechar={() => setEncerrando(null)} sobretitulo="Encerrar sessão" titulo="Resumo da sessão" largura="680px">
        {encerrando && (
          <form className={styles.encerrarForm} onSubmit={salvarSessao}>
            <p className={styles.dicaEncerrar}>
              {encerrando.novas === 1 ? '1 pista nova' : `${encerrando.novas} pistas novas`} nesta sessão. Revise o texto: ele vira uma sessão nova em Sessões.
              As notas da mesa zeram; as pistas continuam marcadas no mural.
            </p>
            <label>
              <span>Título</span>
              <input value={encerrando.titulo} onChange={(e) => setEncerrando((x) => ({ ...x, titulo: e.target.value }))} maxLength={80} />
            </label>
            <label>
              <span>Resumo <small>(os jogadores leem)</small></span>
              <textarea rows={7} value={encerrando.resumo} onChange={(e) => setEncerrando((x) => ({ ...x, resumo: e.target.value }))} />
            </label>
            <label>
              <span>Notas do mestre <small>(só você vê)</small></span>
              <textarea rows={8} value={encerrando.notas_mestre} onChange={(e) => setEncerrando((x) => ({ ...x, notas_mestre: e.target.value }))} />
            </label>
            <div className={styles.encerrarBotoes}>
              <button type="button" onClick={() => setEncerrando(null)}>Continuar jogando</button>
              <button type="submit" className={styles.salvarSessao} disabled={salvandoSessao}>
                {salvandoSessao ? 'Salvando…' : 'Salvar em Sessões'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal aberto={Boolean(mapasDaSessao)} onFechar={() => setMapasDaSessao(null)} sobretitulo={mapasDaSessao ? `Sessão ${mapasDaSessao.sessao.numero}` : ''} titulo="Encerrar mapas" largura="620px">
        {mapasDaSessao && (
          <EncerrarMapas
            campanhaId={campanhaId}
            sessao={mapasDaSessao.sessao}
            mapas={mapasDaSessao.mapas}
            agentes={Object.fromEntries(fichas.filter((f) => f.tipo === 'jogador').map((f) => [f.id, f.nome]))}
            onCancelar={() => setMapasDaSessao(null)}
            onFeito={() => setMapasDaSessao(null)}
          />
        )}
      </Modal>

      {/* Depois dos mapas (se houver): um modal de cada vez */}
      <Modal aberto={lembrarBackup && !mapasDaSessao} onFechar={() => setLembrarBackup(false)} sobretitulo="Sessão salva" titulo="Fazer backup?" largura="480px">
        {lembrarBackup && !mapasDaSessao && <BackupDrive />}
      </Modal>

      <div className={styles.grade}>
        {/* Cenas */}
        <nav className={styles.cenas} aria-label="Cenas">
          <h2>Cenas</h2>
          {d.cenas.length === 0 && <p className={styles.vazio}>A missão não tem cenas.</p>}
          {d.cenas.map((c, n) => {
            const achadas = d.pistas.filter((p) => p.cenaId === c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-current={c.id === cena?.id || undefined}
                onClick={() => mudarMesa((m) => ({ ...m, cenaAtual: c.id }))}
              >
                <i>{n + 1}</i>
                <span>{c.nome || `Cena ${n + 1}`}</span>
                {achadas.length > 0 && <small>{achadas.filter((p) => encontradas.has(p.id)).length}/{achadas.length}</small>}
              </button>
            );
          })}
          {d.gancho.texto && (
            <details className={styles.briefing}>
              <summary>Briefing</summary>
              <p>{d.gancho.texto}</p>
            </details>
          )}
        </nav>

        {/* A cena atual */}
        <section className={styles.cena} aria-label="Cena atual">
          {cena ? (
            <>
              <h2>{cena.nome || 'Cena sem nome'}</h2>
              {cena.descricao && <p className={styles.descricao}>{cena.descricao}</p>}
              {cena.mapaId && <Link to="../mapas" className={styles.mapa}>▦ Abrir mapas</Link>}
              {playlists.find((m) => m.id === cena.musicaId) && (() => {
                const musica = playlists.find((m) => m.id === cena.musicaId);
                return (
                  <button type="button" className={styles.mapa} onClick={() => tocarMusica(musica)} title="Toca para todos que estão ouvindo">
                    ♪ {musicaTocada === musica.id ? 'Tocando' : 'Tocar a música da cena'}: {musica.nome}
                  </button>
                );
              })()}

              {cena.fichas.length > 0 && (
                <div className={styles.bloco}>
                  <h3>Quem está aqui</h3>
                  <ul className={styles.pessoas}>
                    {cena.fichas.filter((id) => porFicha[id]).map((id) => {
                      const f = porFicha[id];
                      const n = npcDe[id];
                      return (
                        <li key={id}>
                          <b>{f.nome}</b>
                          {n?.sabe && <small><em>Sabe:</em> {n.sabe}</small>}
                          {n?.esconde && <small><em>Esconde:</em> {n.esconde}</small>}
                          {n?.reacao && <small><em>Reage:</em> {n.reacao}</small>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {combatesDaCena.length > 0 && (
                <div className={styles.bloco}>
                  <h3>Combates desta cena</h3>
                  <div className={styles.combatesCena}>
                    {combatesDaCena.map((c, n) => (
                      <Link key={c.id} to={`../combate?abrir=${c.combateId}`} className={styles.combate}>✸ {c.nome || `Combate ${n + 1}`}</Link>
                    ))}
                  </div>
                </div>
              )}

              {puzzlesDaCena.length > 0 && (
                <div className={styles.bloco}>
                  <h3>Puzzles desta cena</h3>
                  <ul className={styles.puzzlesCena}>
                    {puzzlesDaCena.map((p) => (
                      <li key={p.id}>
                        <b>{p.nome}</b>
                        <small>{p.estado.resolvido ? 'Resolvido' : p.dados.liberado ? 'Com o grupo' : 'Rascunho'}</small>
                        {!p.estado.resolvido && (
                          <button type="button" onClick={() => liberarPuzzle(p)}>{p.dados.liberado ? 'Esconder' : 'Liberar'}</button>
                        )}
                        <Link to={`../puzzles?abrir=${p.id}`}>Abrir</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {lequesDaCena.length > 0 && (
                <div className={styles.bloco}>
                  <h3>Itens desta cena</h3>
                  <ul className={styles.puzzlesCena}>
                    {lequesDaCena.map((l) => {
                      const cartas = itensDosLeques.filter((i) => i.dados.lequeId === l.id);
                      const liberadas = cartas.filter((i) => i.dados.liberado).length;
                      const todas = cartas.length > 0 && liberadas === cartas.length;
                      return (
                        <li key={l.id}>
                          <b>{l.nome || 'Leque sem nome'}</b>
                          <small>{cartas.length} {cartas.length === 1 ? 'carta' : 'cartas'} · {liberadas ? `${liberadas} com o grupo` : 'nenhuma liberada'}</small>
                          {cartas.length > 0 && (
                            <button type="button" onClick={() => liberarLeque(l, !todas)}>{todas ? 'Esconder' : 'Liberar'}</button>
                          )}
                          <Link to={`../itens?leque=${l.id}`}>Abrir</Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className={styles.bloco}>
                <h3>Pistas desta cena</h3>
                {pistasDaCena.length === 0 ? <p className={styles.vazio}>Nenhuma pista nesta cena.</p> : <ul className={styles.pistas}>{pistasDaCena.map(pista)}</ul>}
              </div>
            </>
          ) : (
            <p className={styles.vazio}>Escolha uma cena.</p>
          )}

          {pistasSoltas.length > 0 && (
            <div className={styles.bloco}>
              <h3>Pistas sem cena</h3>
              <ul className={styles.pistas}>{pistasSoltas.map(pista)}</ul>
            </div>
          )}
          <p className={styles.aviso}>As pistas marcadas aparecem para os jogadores em Investigação (só o texto e a cena).</p>
        </section>

        {/* Notas rápidas */}
        <aside className={styles.notas} aria-label="Notas rápidas">
          <h2>Notas da sessão</h2>
          <form onSubmit={anotar}>
            <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que aconteceu…" aria-label="Nova nota" maxLength={300} />
            <button type="submit" disabled={!nota.trim()}>Anotar</button>
          </form>
          <ol>
            {[...d.mesa.notas].reverse().map((n) => (
              <li key={n.id}>
                <small>{n.quando}{n.cenaId ? ` · ${d.cenas.find((c) => c.id === n.cenaId)?.nome ?? ''}` : ''}</small>
                <span>{n.texto}</span>
                <button type="button" onClick={() => mudarMesa((m) => ({ ...m, notas: m.notas.filter((x) => x.id !== n.id) }))} aria-label="Apagar nota">✕</button>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
