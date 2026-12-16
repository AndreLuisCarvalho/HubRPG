import { useEffect, useRef, useState } from 'react';
import Modal from '../../../../components/Modal/Modal';
import Seletor from '../../../../components/Seletor/Seletor';
import { api } from '../../../../services/api';
import { useConta } from '../../../../conta/conta';
import { useAoMudar } from '../../../../services/tempoReal';
import { IconeFisico } from '../../../../components/Dados/IconesDosDados';
import { pedidoDeAbrir, useVisao } from '../../visao';
import Arena from './Arena';
import { COMBATE_NOVO, novoId, ordenarPorIniciativa, verParticipante } from './regrasCombate';
import { CaixaDeDados, ChaveDosDados, ehFisico, pedidoDeTeste } from './DadosFisicos';
import styles from './Combate.module.scss';
import { mapaInicial } from './furtividade';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

/**
 * Aba Combate: a lista de combates da campanha e, ao abrir um, a arena.
 * O combate fica salvo no servidor a cada mudança (dá para recarregar no meio da luta).
 */
export default function Combate({ campanha }) {
  const [combates, setCombates] = useState(null);
  const [fichas, setFichas] = useState({});
  const [sessoes, setSessoes] = useState([]);
  const [abertoId, setAbertoId] = useState(null);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState('');
  const [visao, trocarVisao, podeTrocarVisao] = useVisao(campanha.id);
  const { usuario } = useConta();
  const fila = useRef(Promise.resolve());
  const combatesRef = useRef(combates);
  useEffect(() => { combatesRef.current = combates; });
  const ehOrdem = campanha.sistema_id === 'ordem-paranormal';

  // A lista de combates com só os que mudaram trocados (busca cada um; o que sumiu sai da lista)
  async function combatesComOsQueMudaram(ids) {
    const novos = await Promise.all(ids.map((id) => api.buscarCombate(id).then((x) => [id, x]).catch(() => [id, null])));
    let lista = combatesRef.current ?? [];
    for (const [id, combate] of novos) {
      lista = combate
        ? (lista.some((x) => x.id === id) ? lista.map((x) => (x.id === id ? combate : x)) : [combate, ...lista])
        : lista.filter((x) => x.id !== id);
    }
    return lista;
  }

  // Quem está em cada luta (e se ela está em andamento): muda isso, muda o que a conta vê das fichas
  const quemLuta = (lista) => lista
    .map((x) => `${x.id}:${x.dados.estado}:${(x.dados.participantes ?? []).map((p) => `${p.fichaId ?? p.id}${p.oculto ? '*' : ''}`).sort().join(',')}`)
    .sort().join('|');

  useEffect(() => {
    const vivo = { ok: true };
    Promise.all([
      api.listarCombates(campanha.id),
      api.listarFichasDaLuta(campanha.id),
      api.listarSessoes(campanha.id).catch(() => []),
    ])
      .then(([c, f, s]) => {
        if (!vivo.ok) return;
        setCombates(c);
        setFichas(Object.fromEntries(f.map((x) => [x.id, x])));
        setSessoes(s);
        // ?abrir=3: abre esse combate; senão, o que estiver em andamento
        const pedido = pedidoDeAbrir();
        const alvo = c.find((x) => x.id === pedido) ?? c.find((x) => x.dados.estado === 'andamento');
        if (alvo) setAbertoId(alvo.id);
      })
      .catch((e) => vivo.ok && setErro(e.message));
    return () => { vivo.ok = false; };
  }, [campanha.id]);

  /*
   * Tempo real: alguém agiu em outra tela. Recarrega na fila (depois do que esta tela ainda está salvando),
   * e o combate novo chega à arena, que anima o que mudou (golpes, quedas, vez, vitória).
   * Fichas: só as que mudaram (o aviso traz o id de cada uma). A lista inteira só volta quando muda
   * QUEM está na luta (combate começou/acabou, entrou ou saiu alguém, revelou um oculto): é aí que
   * muda o que esta conta pode ver das fichas.
   * Combates: também só o que mudou (um combate longo chega a ~30 KB com o registro, e a campanha
   * acumula os antigos). A lista inteira só quando um combate foi criado ou apagado.
   */
  useAoMudar(campanha.id, ['combates', 'fichas', 'sessoes'], (eventos) => {
    const tabelas = new Set(eventos.map((e) => e.tabela));
    const tudo = tabelas.has('*');
    const deFichas = eventos.filter((e) => e.tabela === 'fichas');
    const fichaSemId = deFichas.some((e) => !e.id || e.acao !== 'mudou');   // criou, apagou ou não disse qual
    const idsFichas = [...new Set(deFichas.map((e) => e.id).filter(Boolean))];
    const deCombates = eventos.filter((e) => e.tabela === 'combates');
    const listaDeCombates = tudo || deCombates.some((e) => !e.id || e.acao !== 'mudou');
    const idsCombates = [...new Set(deCombates.map((e) => e.id).filter(Boolean))];
    fila.current = fila.current.then(async () => {
      const [c, s] = await Promise.all([
        listaDeCombates ? api.listarCombates(campanha.id) : idsCombates.length ? combatesComOsQueMudaram(idsCombates) : null,
        tudo || tabelas.has('sessoes') ? api.listarSessoes(campanha.id).catch(() => null) : null,
      ]);
      const mudouQuemLuta = c && quemLuta(c) !== quemLuta(combatesRef.current ?? []);
      if (tudo || fichaSemId || mudouQuemLuta) {
        const f = await api.listarFichasDaLuta(campanha.id);
        setFichas(Object.fromEntries(f.map((x) => [x.id, x])));
      } else if (idsFichas.length) {
        const novas = await Promise.all(idsFichas.map((id) => api.buscarFichaDaLuta(id).catch(() => null)));
        setFichas((mapa) => ({ ...mapa, ...Object.fromEntries(novas.filter(Boolean).map((x) => [x.id, x])) }));
      }
      // O mestre começou um combate agora: os jogadores que estão na lista entram nele
      const comecou = c?.find((x) => x.dados.estado === 'andamento'
        && combatesRef.current?.find((y) => y.id === x.id)?.dados.estado !== 'andamento');
      if (c) setCombates(c);
      if (s) setSessoes(s);
      if (comecou && !podeTrocarVisao) setAbertoId((atual) => atual ?? comecou.id);
    }).catch(() => {});
  }, { esperar: false });

  const aberto = combates?.find((c) => c.id === abertoId);

  // Salva na hora na tela e manda ao servidor em fila (as mudanças chegam na ordem em que foram feitas)
  function salvarCombate(id, mudancas) {
    setCombates((lista) => lista.map((c) => (c.id === id ? { ...c, ...mudancas } : c)));
    fila.current = fila.current
      .then(() => api.atualizarCombate(id, mudancas))
      .then((salvo) => {
        // Furtivo, tela de jogador: o servidor revela a zona recém-visitada e quem está nela (o mestre sabe tudo)
        if (visao === 'mestre' || !salvo?.dados?.zonas) return;
        setCombates((lista) => lista.map((c) => {
          if (c.id !== id) return c;
          const lidos = new Map((salvo.dados.participantes ?? []).map((p) => [p.id, p]));
          const participantes = (c.dados.participantes ?? []).map((p) => {
            const s = lidos.get(p.id);
            return s && Boolean(s.sombra) !== Boolean(p.sombra) ? s : p;
          });
          return { ...c, dados: { ...c.dados, zonas: salvo.dados.zonas, conhecidas: salvo.dados.conhecidas, participantes } };
        }));
      })
      .catch((e) => setErro(`Não foi possível salvar o combate: ${e.message}`));
  }

  // Dano/cura numa ficha: muda na tela e grava (o servidor mescla "dados")
  function mudarFicha(fichaId, parcial) {
    setFichas((mapa) => ({ ...mapa, [fichaId]: { ...mapa[fichaId], dados: { ...mapa[fichaId].dados, ...parcial } } }));
    fila.current = fila.current
      .then(() => api.atualizarFicha(fichaId, { dados: parcial }))
      .catch((e) => setErro(`Não foi possível salvar a ficha: ${e.message}`));
  }

  async function criar(nome, sessaoId, fisico, tipo) {
    const novo = await api.criarCombate(campanha.id, {
      nome, sessao_id: sessaoId, dados: { ...COMBATE_NOVO, dadosFisicos: fisico, ...(tipo === 'furtivo' && { tipo: 'furtivo', zonas: mapaInicial(), conhecidas: [] }) },
    });
    setCombates((lista) => [novo, ...lista]);
    setCriando(false);
    setAbertoId(novo.id);
  }

  async function excluir(combate) {
    if (!(await confirmar({ titulo: 'Apagar o combate?', texto: `“${combate.nome}” será apagado. O dano já gravado nas fichas continua.`, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirCombate(combate.id);
      setCombates((lista) => lista.filter((c) => c.id !== combate.id));
      setAbertoId(null);
    } catch (e) {
      setErro(e.message);
    }
  }

  /*
   * Iniciativa nos dados físicos: o agente deste jogador entrou num combate em preparação e rola na mesa
   * de verdade. A caixa abre aqui (na lista ou na arena); "Cancelar" adia, e o aviso fica para reabrir.
   * (Na tela da mesa — o mestre na visão Jogadores —, vale para qualquer agente.)
   */
  const [adiadas, setAdiadas] = useState([]);   // as que o jogador deixou para depois (chaves)
  const pendentes = visao === 'mestre' ? [] : (combates ?? [])
    .filter((c) => c.dados.estado === 'preparando')
    .flatMap((c) => (c.dados.participantes ?? [])
      .filter((p) => p.lado === 'agentes' && p.iniciativa == null && ehFisico(c.dados)
        && (podeTrocarVisao || fichas[p.fichaId]?.dono_id === usuario.id))
      .map((p) => ({ combate: c, p, ver: verParticipante(p, fichas), chave: `${c.id}-${p.id}` })));
  const pendente = pendentes.find((x) => !adiadas.includes(x.chave)) ?? null;

  function enviarIniciativa({ combate, p, ver }, teste) {
    const iniRolagem = { formula: ver.formula, natural: teste.natural, bonus: teste.total - teste.natural, sorte: Math.random(), fisico: true };
    const d = combate.dados;
    const texto = `${ver.nome} rolou a iniciativa nos dados físicos: ${teste.total} (${ver.formula}, d20 ${teste.natural}).`;
    salvarCombate(combate.id, {
      dados: {
        ...d,
        participantes: ordenarPorIniciativa(d.participantes.map((x) => (x.id === p.id ? { ...x, iniciativa: teste.total, iniRolagem } : x))),
        log: [...(d.log ?? []), { id: novoId(), rodada: d.rodada, tipo: 'sistema', texto, textoJogadores: null, carimbo: null }],
      },
    });
  }

  const caixaIniciativa = pendente && (
    <CaixaDeDados
      key={pendente.chave}
      pedido={pedidoDeTeste(pendente.ver.formula, {
        titulo: `Iniciativa de ${pendente.ver.nome}`,
        sobretitulo: pendente.combate.nome,
      })}
      onPronto={(r) => (r ? enviarIniciativa(pendente, r) : setAdiadas((l) => [...l, pendente.chave]))}
    />
  );
  // Adiou: um aviso para reabrir a caixa
  const avisoIniciativa = !pendente && pendentes.length > 0 && (
    <button type="button" className={styles.avisoIniciativa} onClick={() => setAdiadas([])}>
      <IconeFisico tamanho={16} /> Role a iniciativa de {pendentes.length > 1 ? `${pendentes.length} agentes` : pendentes[0].ver.nome} nos dados físicos
    </button>
  );

  // O jogador não tem a chave: fica sempre na visão dos jogadores
  const chaveVisao = podeTrocarVisao && (
    <div className={styles.visao} role="radiogroup" aria-label="Visão">
      <button type="button" role="radio" aria-checked={visao === 'mestre'} onClick={() => trocarVisao('mestre')}>Mestre</button>
      <button type="button" role="radio" aria-checked={visao !== 'mestre'} onClick={() => trocarVisao('jogadores')}>Jogadores</button>
    </div>
  );

  if (!ehOrdem) {
    return (
      <section className={styles.pagina}>
        <header className={styles.topo}><h1>Combate</h1></header>
        <p className={styles.vazio}>Por enquanto a arena de combate funciona só em campanhas de Ordem Paranormal.</p>
      </section>
    );
  }

  if (aberto) {
    return (
      <>
      {caixaIniciativa}
      {avisoIniciativa}
      <Arena
        key={aberto.id}
        combate={aberto}
        fichas={fichas}
        sessao={sessoes.find((s) => s.id === aberto.sessao_id)}
        mestre={visao === 'mestre'}
        chaveVisao={chaveVisao}
        // Jogador da campanha: age só com o agente dele
        meuUsuarioId={podeTrocarVisao ? null : usuario.id}
        erro={erro}
        onSalvar={(mudancas) => salvarCombate(aberto.id, mudancas)}
        onMudarFicha={mudarFicha}
        onVoltar={() => setAbertoId(null)}
        onExcluir={() => excluir(aberto)}
      />
      </>
    );
  }

  const emAndamento = (combates ?? []).filter((c) => c.dados.estado !== 'encerrado');
  const encerrados = (combates ?? []).filter((c) => c.dados.estado === 'encerrado');
  const nomeSessao = (id) => {
    const s = sessoes.find((x) => x.id === id);
    return s ? `Sessão ${s.numero}${s.titulo ? ` · ${s.titulo}` : ''}` : 'Sem sessão';
  };

  const item = (c) => (
    <li key={c.id} className={styles.linhaCombate}>
      <button type="button" className={styles.itemCombate} onClick={() => setAbertoId(c.id)}>
        <span className={styles.selo} data-estado={c.dados.estado}>
          {{ preparando: 'Preparando', andamento: `Rodada ${c.dados.rodada}`, encerrado: 'Encerrado' }[c.dados.estado]}
        </span>
        {c.dados.tipo === 'furtivo' && <span className={styles.selo} data-estado="furtivo">Furtivo</span>}
        <b>{c.nome}</b>
        <small>{nomeSessao(c.sessao_id)} · {c.dados.participantes?.length ?? 0} na luta</small>
      </button>
      {/* Mestre: apagar direto da lista (pede confirmação; o dano já gravado nas fichas continua) */}
      {visao === 'mestre' && (
        <button type="button" className={styles.apagarCombate} onClick={() => excluir(c)} aria-label={`Apagar o combate ${c.nome}`} title="Apagar combate">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </svg>
        </button>
      )}
    </li>
  );

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Combate</h1>
        {combates && <span className={styles.contagem}>{combates.length}</span>}
        <div className={styles.acoesTopo}>
          {chaveVisao}
          {visao === 'mestre' && (
            <button type="button" className={styles.novo} onClick={() => setCriando(true)}>+ Novo combate</button>
          )}
        </div>
      </header>

      <p className={styles.dica}>
        Monte o confronto com os agentes, as fichas de ameaças e as criaturas do livro. A iniciativa decide a ordem
        dos turnos; o dano dado aqui fica gravado na ficha.
      </p>

      {erro && <p className="erro">{erro}</p>}
      {caixaIniciativa}
      {avisoIniciativa}
      {!combates && !erro && <p className={styles.dica}>Carregando…</p>}
      {combates?.length === 0 && <p className={styles.vazio}>Nenhum combate ainda. Crie o primeiro quando a ação começar.</p>}

      {emAndamento.length > 0 && <ul className={styles.listaCombates}>{emAndamento.map(item)}</ul>}
      {encerrados.length > 0 && (
        <>
          <h2 className={styles.subtitulo}>Encerrados</h2>
          <ul className={styles.listaCombates}>{encerrados.map(item)}</ul>
        </>
      )}

      <Modal aberto={criando} onFechar={() => setCriando(false)} largura="460px" titulo="Novo combate">
        {criando && <FormCombate sessoes={sessoes} onCriar={criar} onCancelar={() => setCriando(false)} />}
      </Modal>
    </section>
  );
}

function FormCombate({ sessoes, onCriar, onCancelar }) {
  const ultima = [...sessoes].sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0))[0];
  const [nome, setNome] = useState('');
  const [sessaoId, setSessaoId] = useState(ultima ? String(ultima.id) : '');
  const [fisico, setFisico] = useState(false);
  const [tipo, setTipo] = useState('normal');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  async function enviar(e) {
    e.preventDefault();
    if (!nome.trim()) return setErro('Dê um nome ao combate.');
    try {
      setSalvando(true);
      await onCriar(nome.trim(), sessaoId ? Number(sessaoId) : null, fisico, tipo);
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar}>
      <label className={styles.campo}>
        <span>Nome</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Emboscada no galpão" maxLength={60} autoFocus />
      </label>
      <div className={styles.campo}>
        <span>Sessão</span>
        <Seletor
          rotulo="Sessão do combate"
          valor={sessaoId}
          placeholder="Sem sessão"
          opcoes={[
            { valor: '', rotulo: 'Sem sessão' },
            ...sessoes.map((s) => ({ valor: String(s.id), rotulo: `Sessão ${s.numero}${s.titulo ? ` · ${s.titulo}` : ''}` })),
          ]}
          onMudar={setSessaoId}
        />
      </div>
      <div className={styles.campo}>
        <span>Tipo de combate</span>
        <div className={styles.tipos} role="radiogroup" aria-label="Tipo de combate">
          <button type="button" role="radio" aria-checked={tipo === 'normal'} onClick={() => setTipo('normal')}>Normal</button>
          <button type="button" role="radio" aria-checked={tipo === 'furtivo'} onClick={() => setTipo('furtivo')}>Furtivo</button>
        </div>
        <small className={styles.dicaCampo}>
          {tipo === 'furtivo'
            ? 'Infiltração num mapa de zonas: você monta o local (luz, esconderijos, caminhos) e o grupo só vê o que já visitou.'
            : 'Confronto aberto, com iniciativa e turnos.'}
        </small>
      </div>
      <div className={styles.campo}>
        <span>Iniciativa</span>
        <ChaveDosDados rotulo="Iniciativa" fisico={fisico} onMudar={setFisico} grande />
        <small className={styles.dicaCampo}>
          {fisico
            ? 'Cada jogador rola a iniciativa na mesa de verdade e digita o dado.'
            : 'O app rola a iniciativa de todos.'}
          {' '}No resto do combate, cada um escolhe Virtual ou Físico na própria tela.
        </small>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div className={styles.botoes}>
        <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className={styles.primario} disabled={salvando}>{salvando ? 'Criando…' : 'Criar e montar'}</button>
      </div>
    </form>
  );
}
