import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../../../../components/Modal/Modal';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import { lerVisao } from '../../visao';
import RelatorioCombate from '../Combate/RelatorioCombate';
import { relatorioPara } from '../Combate/relatorio';
import { formatarData, organizarSessoes, quantoFalta } from './agenda';
import MapasDaSessao from './MapasDaSessao';
import ResumoSessao from './ResumoSessao';
import styles from './Sessoes.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

const VAZIA = { titulo: '', dia: '', hora: '', resumo: '', notas_mestre: '' };

// "2026-11-20T20:00" ⇄ { dia: '2026-11-20', hora: '20:00' }
const separar = (data = '') => ({ dia: data.slice(0, 10), hora: data.includes('T') ? data.slice(11, 16) : '' });
const juntar = ({ dia, hora }) => (dia ? (hora ? `${dia}T${hora}` : dia) : '');

/**
 * Registro das sessões da campanha: criar, editar e apagar.
 * A Visão geral só mostra o que é feito aqui.
 */
export default function Sessoes({ campanha }) {
  const [sessoes, setSessoes] = useState(null);
  const [erro, setErro] = useState('');
  // null = nenhum formulário; 'nova' = criando; número = id da sessão em edição
  const [editando, setEditando] = useState(null);
  // Combates encerrados (com relatório), para o bloco "Combates" de cada sessão
  const [combates, setCombates] = useState([]);
  const [lendo, setLendo] = useState(null);   // combate com o relatório aberto
  const mestre = lerVisao(campanha.id) === 'mestre';
  // Mapas: os da campanha (para ligar à sessão), os relatórios guardados e o nome de cada agente
  const [mapas, setMapas] = useState([]);
  const [relatorios, setRelatorios] = useState([]);
  const [agentes, setAgentes] = useState({});
  const carregarRelatorios = () => api.relatoriosMapa(campanha.id).then(setRelatorios).catch(() => {});
  const carregarMapas = () => (mestre ? api.listarMapas(campanha.id).then(setMapas).catch(() => {}) : null);

  useEffect(() => {
    const efeito = { ativo: true };
    api.listarSessoes(campanha.id)
      .then((s) => efeito.ativo && setSessoes(s))
      .catch((e) => efeito.ativo && setErro(e.message));
    api.listarCombates(campanha.id)
      .then((c) => efeito.ativo && setCombates(c.filter((x) => x.dados.estado === 'encerrado' && x.dados.relatorio)))
      .catch(() => {});
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  // Puzzles resolvidos (ou que esgotaram o tempo) em cada sessão: o registro fica no próprio puzzle
  const [puzzles, setPuzzles] = useState([]);
  const carregarPuzzles = () => api.listarPuzzles(campanha.id).then((l) => setPuzzles(l.filter((p) => p.estado.registro))).catch(() => {});
  useEffect(() => { carregarPuzzles(); }, [campanha.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useAoMudar(campanha.id, ['puzzles'], carregarPuzzles, { esperar: false });

  useEffect(() => {
    carregarRelatorios();
    carregarMapas();
    if (mestre) {
      api.listarFichas(campanha.id, 'jogador')
        .then((fs) => setAgentes(Object.fromEntries(fs.map((f) => [f.id, f.nome]))))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir (e ao trocar de visão)
  }, [campanha.id, mestre]);

  // Tempo real: relatório de mapa novo/apagado (aviso de "sessoes") ou mapa criado/apagado
  useAoMudar(campanha.id, ['sessoes', 'mapas'], () => { carregarRelatorios(); carregarMapas(); }, { esperar: false });

  // Tempo real: sessão nova ou editada, combate encerrado (espera terminar o formulário aberto).
  // Combate: só o que mudou (durante a luta, cada golpe é um aviso; a lista inteira pesaria)
  useAoMudar(campanha.id, ['sessoes', 'combates'], (eventos) => {
    const tudo = eventos.some((e) => e.tabela === '*');
    if (tudo || eventos.some((e) => e.tabela === 'sessoes')) api.listarSessoes(campanha.id).then(setSessoes).catch(() => {});
    const deCombates = eventos.filter((e) => e.tabela === 'combates');
    const comRelatorio = (x) => x.dados.estado === 'encerrado' && x.dados.relatorio;
    if (tudo || deCombates.some((e) => !e.id || e.acao !== 'mudou')) {
      api.listarCombates(campanha.id).then((c) => setCombates(c.filter(comRelatorio))).catch(() => {});
    } else {
      for (const id of new Set(deCombates.map((e) => e.id))) {
        api.buscarCombate(id)
          .then((c) => setCombates((lista) => {
            const sem = (lista ?? []).filter((x) => x.id !== id);
            return comRelatorio(c) ? [c, ...sem].sort((a, b) => b.id - a.id) : sem;
          }))
          .catch(() => {});
      }
    }
  });

  async function salvar(sessao, rascunho) {
    const dados = {
      titulo: rascunho.titulo.trim(),
      data: juntar(rascunho),
      resumo: rascunho.resumo.trim(),
      notas_mestre: rascunho.notas_mestre.trim(),
    };
    const salva = sessao
      ? await api.atualizarSessao(sessao.id, dados)
      : await api.criarSessao(campanha.id, dados);
    setSessoes((lista) => (sessao ? lista.map((s) => (s.id === salva.id ? salva : s)) : [...lista, salva]));
    setEditando(null);
  }

  async function excluir(sessao) {
    const nome = `Sessão ${sessao.numero}${sessao.titulo ? ` (${sessao.titulo})` : ''}`;
    if (!(await confirmar({ titulo: 'Apagar a sessão?', texto: `${nome} será apagada. Isso não pode ser desfeito.`, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirSessao(sessao.id);
      setSessoes((lista) => lista.filter((s) => s.id !== sessao.id));
    } catch (e) {
      setErro(e.message);
    }
  }

  // Iniciar (a outra ao vivo para) ou encerrar a sessão; os jogadores recebem o aviso pelo tempo real
  async function aoVivo(sessao, ligar) {
    try {
      await api.sessaoAoVivo(campanha.id, sessao.id, ligar);
      setSessoes(await api.listarSessoes(campanha.id));
    } catch (e) {
      setErro(e.message);
    }
  }

  // Marcadas primeiro (da mais próxima), depois as jogadas (da mais recente)
  const { futuras = [] } = sessoes ? organizarSessoes(sessoes) : {};
  const ordenadas = sessoes
    ? [...futuras, ...sessoes.filter((s) => !futuras.includes(s)).sort((a, b) => b.numero - a.numero)]
    : [];

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Sessões</h1>
        {sessoes && <span className={styles.contagem}>{sessoes.length}</span>}
        {editando !== 'nova' && campanha.papel === 'mestre' && (
          <button type="button" className={styles.nova} onClick={() => setEditando('nova')}>+ Nova sessão</button>
        )}
      </header>

      <p className={styles.dica}>
        Marque a data para a sessão aparecer como <b>próxima</b> na Visão geral. Depois de jogar,
        escreva o resumo: ele vira o “na última sessão”.
      </p>

      {erro && <p className="erro">{erro}</p>}
      {!sessoes && !erro && <p className={styles.dica}>Carregando…</p>}

      {editando === 'nova' && (
        <FormSessao
          titulo={`Sessão ${(Math.max(0, ...(sessoes ?? []).map((s) => s.numero)) || 0) + 1}`}
          onSalvar={(r) => salvar(null, r)}
          onCancelar={() => setEditando(null)}
        />
      )}

      {sessoes?.length === 0 && editando !== 'nova' && (
        <p className={styles.vazio}>Nenhuma sessão ainda. Comece pela primeira.</p>
      )}

      <ul className={styles.lista}>
        {ordenadas.map((s) => (
          <li key={s.id}>
            {editando === s.id ? (
              <FormSessao
                titulo={`Sessão ${s.numero}`}
                inicial={{ titulo: s.titulo ?? '', resumo: s.resumo ?? '', notas_mestre: s.notas_mestre ?? '', ...separar(s.data ?? '') }}
                onSalvar={(r) => salvar(s, r)}
                onCancelar={() => setEditando(null)}
              />
            ) : (
              <CartaoSessao
                sessao={s}
                marcada={futuras.includes(s)}
                combates={combates.filter((c) => c.sessao_id === s.id)}
                puzzles={puzzles.filter((p) => p.estado.registro.sessaoId === s.id)}
                onLerCombate={setLendo}
                podeEditar={campanha.papel === 'mestre'}
                onEditar={() => setEditando(s.id)}
                onExcluir={() => excluir(s)}
                onAoVivo={(ligar) => aoVivo(s, ligar)}
                mapasBloco={(
                  <MapasDaSessao
                    campanhaId={campanha.id}
                    sessao={s}
                    mestre={mestre}
                    mapas={mapas}
                    relatorios={relatorios}
                    agentes={agentes}
                    onSessao={(salva) => { setSessoes((lista) => lista.map((x) => (x.id === salva.id ? salva : x))); carregarMapas(); }}
                    onRelatorios={carregarRelatorios}
                  />
                )}
              />
            )}
          </li>
        ))}
      </ul>

      <Modal aberto={Boolean(lendo)} onFechar={() => setLendo(null)} largura="960px" classeCaixa={styles.caixaRelatorio}>
        {lendo && (
          <RelatorioCombate
            relatorio={relatorioPara(lendo.dados.relatorio, mestre)}
            mestre={mestre}
            nome={lendo.nome}
            combateId={lendo.id}
            sessao={sessoes?.find((s) => s.id === lendo.sessao_id)}
            compacto
          />
        )}
      </Modal>
    </section>
  );
}

function CartaoSessao({ sessao, marcada, combates, puzzles = [], onLerCombate, podeEditar, onEditar, onExcluir, onAoVivo, mapasBloco }) {
  const [verNotas, setVerNotas] = useState(false);

  return (
    <article className={`${styles.cartao} ${marcada ? styles.marcada : ''}`}>
      <header>
        <span className={styles.numero}>Sessão {sessao.numero}</span>
        {sessao.ao_vivo ? <span className={styles.aoVivo}>Ao vivo</span> : null}
        {marcada && <span className={styles.selo}>Marcada · {quantoFalta(sessao.data)}</span>}
      </header>
      {sessao.titulo && <b className={styles.tituloSessao}>{sessao.titulo}</b>}
      {sessao.data && <time dateTime={sessao.data}>{formatarData(sessao.data)}</time>}
      {sessao.resumo
        ? <ResumoSessao texto={sessao.resumo} previa />
        : !marcada && <p className={styles.semResumo}>Sem resumo ainda.</p>}

      {/* Combates da sessão: o relatório de missão de cada um */}
      {combates.length > 0 && (
        <div className={styles.combates}>
          <span className={styles.numero}>Combates</span>
          <ul>
            {combates.map((c) => {
              const r = c.dados.relatorio;
              const ameacas = r.participantes.filter((p) => p.lado === 'ameacas' && !p.oculto);
              const derrotadas = ameacas.filter((p) => p.situacao === 'Derrotado').length;
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => onLerCombate(c)}>
                    <b>{c.nome}</b>
                    <small>{r.rodadas} rodada{r.rodadas === 1 ? '' : 's'} · {derrotadas}/{ameacas.length} ameaças derrotadas</small>
                    <span>Ver relatório →</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Puzzles da sessão: o que foi resolvido (ou esgotou o tempo) nela */}
      {puzzles.length > 0 && (
        <div className={styles.combates}>
          <span className={styles.numero}>Puzzles</span>
          <ul>
            {puzzles.map((p) => (
              <li key={p.id}>
                <Link to={`../puzzles?abrir=${p.id}`}>
                  <b>{p.nome}</b>
                  <small>{p.estado.registro.texto.replace(`${p.nome}: `, '')}</small>
                  <span>Abrir →</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Mapas da sessão: ligar (mestre), encerrar e os relatórios */}
      {mapasBloco}

      {/* Escondidas por padrão: não é sigilo de verdade (ainda não há login), só discrição */}
      {sessao.notas_mestre && verNotas && (
        <div className={styles.notasMestre}>
          <span className={styles.numero}>Notas do mestre</span>
          <ResumoSessao texto={sessao.notas_mestre} />
        </div>
      )}

      <div className={styles.acoes}>
        {sessao.notas_mestre && (
          <button type="button" onClick={() => setVerNotas((v) => !v)} aria-expanded={verNotas}>
            {verNotas ? 'Esconder notas do mestre' : 'Notas do mestre'}
          </button>
        )}
        {podeEditar && (sessao.ao_vivo
          ? <button type="button" onClick={() => onAoVivo(false)}>Encerrar sessão</button>
          : <button type="button" onClick={() => onAoVivo(true)}>Iniciar sessão</button>)}
        {podeEditar && <button type="button" onClick={onEditar}>Editar</button>}
        {podeEditar && <button type="button" className={styles.perigo} onClick={onExcluir}>Apagar</button>}
      </div>
    </article>
  );
}

function FormSessao({ titulo, inicial = VAZIA, onSalvar, onCancelar }) {
  const [rascunho, setRascunho] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const mudar = (campo, valor) => setRascunho((r) => ({ ...r, [campo]: valor }));

  async function enviar(e) {
    e.preventDefault();
    try {
      setSalvando(true);
      setErro('');
      await onSalvar(rascunho);
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar}>
      <span className={styles.numero}>{titulo}</span>

      <label className={styles.campo}>
        <span>Título</span>
        <input value={rascunho.titulo} onChange={(e) => mudar('titulo', e.target.value)} placeholder="Ex.: O hospital abandonado" maxLength={80} />
      </label>

      <div className={styles.linha}>
        <label className={styles.campo}>
          <span>Data</span>
          <input type="date" value={rascunho.dia} onChange={(e) => mudar('dia', e.target.value)} />
        </label>
        <label className={styles.campo}>
          <span>Hora (opcional)</span>
          <input type="time" value={rascunho.hora} onChange={(e) => mudar('hora', e.target.value)} disabled={!rascunho.dia} />
        </label>
      </div>

      <label className={styles.campo}>
        <span>Resumo</span>
        <textarea
          value={rascunho.resumo}
          onChange={(e) => mudar('resumo', e.target.value)}
          rows={5}
          placeholder={'O que aconteceu, para todos lerem. Dica de formato:\n1. Título de um tópico\nTermo: explicação\n- item de lista'}
        />
        <small className={styles.ajuda}>
          Linhas como “1. O Gancho” viram tópicos que abrem e fecham; “Termo: explicação” fica em destaque;
          linhas com “-” viram lista.
        </small>
      </label>

      <label className={styles.campo}>
        <span>Notas do mestre</span>
        <textarea
          value={rascunho.notas_mestre}
          onChange={(e) => mudar('notas_mestre', e.target.value)}
          rows={4}
          placeholder="Mecânicas, segredos, o que os jogadores ainda não sabem… Não aparece na Visão geral."
        />
      </label>

      {erro && <p className="erro">{erro}</p>}

      <div className={styles.botoes}>
        <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className={styles.primario} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}
