import { useEffect, useRef, useState } from 'react';
import Modal from '../../../../components/Modal/Modal';
import Seletor from '../../../../components/Seletor/Seletor';
import { useRolagem } from '../../../../components/Dados/rolagem';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import {
  ITEM_NOVO, itemDoLivro, temDano, TIPOS_DE_ITEM,
} from '../../../../sistemas/ordemParanormal/itensCampanha';
import { copiarParaAgentes, entregarItem, tirarDoDono } from './entregar';
import { pedidoDano } from '../../../../sistemas/ordemParanormal/rolagens';
import CartaItem from './CartaItem';
import DoLivro from './DoLivro';
import FormItem from './FormItem';
import { detalhesDoLeque, FormLeque, FormLequePessoal, LequeAberto, MonteDeCartas } from './Leques';
import useArrastarCartas from './useArrastarCartas';
import { pedidoDeAbrir } from '../../visao';
import styles from './Itens.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

const normalizar = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Itens da campanha: o catálogo do mestre em cartas. Cada carta pode ser entregue a um agente
 * (vai para o inventário dele, e para os ataques se causar dano); o catálogo guarda quem está com ela.
 */
export default function Itens({ campanha }) {
  const [itens, setItens] = useState(null);
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const [leques, setLeques] = useState([]);
  // Leques pessoais do jogador (agrupam só as cartas dele; ficam neste aparelho): [{ id: 'p…', nome, itemIds }]
  const chaveMeus = `hubrpg:leques-pessoais:${campanha.id}`;
  const [meus, setMeus] = useState(() => { try { return JSON.parse(localStorage.getItem(chaveMeus) || '[]'); } catch { return []; } });
  const gravarMeus = (lista) => { setMeus(lista); try { localStorage.setItem(chaveMeus, JSON.stringify(lista)); } catch { /* sem espaço */ } };
  const [lequeAberto, setLequeAberto] = useState(null);   // id do leque aberto em arco
  const [missoes, setMissoes] = useState([]);   // para nomear as cenas (só o mestre)
  const [sessoes, setSessoes] = useState([]);
  const [mapas, setMapas] = useState([]);   // para o "onde foi achado" (só o mestre)
  const [agentes, setAgentes] = useState([]);
  const [erro, setErro] = useState('');
  const [tipo, setTipo] = useState('todos');
  const [busca, setBusca] = useState('');
  const [sessaoFiltro, setSessaoFiltro] = useState('');
  // { modo: 'ver' | 'editar' | 'novo' | 'livro', item }
  const [janela, setJanela] = useState(null);
  const temLivro = campanha.sistema_id === 'ordem-paranormal';
  // Jogador: só vê (o servidor já manda só os liberados e os que estão com o agente dele)
  const mestre = campanha.papel === 'mestre';

  useEffect(() => {
    const efeito = { ativo: true };
    Promise.all([
      api.listarItens(campanha.id),
      api.listarSessoes(campanha.id).catch(() => []),
      api.listarFichas(campanha.id, 'jogador').catch(() => []),
      api.listarLeques(campanha.id).catch(() => []),
      mestre ? api.listarMissoes(campanha.id).catch(() => []) : Promise.resolve([]),
      mestre ? api.listarMapas(campanha.id).catch(() => []) : Promise.resolve([]),
    ])
      .then(([i, s, f, l, m, mp]) => {
        if (!efeito.ativo) return;
        setItens(i);
        setSessoes(s);
        setAgentes(f);
        setLeques(l);
        setMissoes(m);
        setMapas(mp);
        // ?leque=3 (vindo de uma cena do Roteiro): abre esse leque
        const lequePedido = Number(new URLSearchParams(window.location.search).get('leque'));
        if (lequePedido && l.some((x) => x.id === lequePedido)) {
          setLequeAberto(lequePedido);
          window.history.replaceState(window.history.state, '', window.location.pathname);
        }
        // ?abrir=7 (vindo de um pino do mapa): abre a carta desse item
        const pedido = pedidoDeAbrir();
        const alvo = i.find((x) => x.id === pedido);
        if (alvo) setJanela({ modo: 'ver', item: alvo });
      })
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  // Tempo real: item novo, liberado ou entregue a um agente (espera fechar a carta aberta)
  useAoMudar(campanha.id, ['itens', 'fichas', 'leques'], (eventos) => {
    const tudo = eventos.some((e) => e.tabela === '*');
    if (tudo || eventos.some((e) => e.tabela === 'itens' || e.tabela === 'leques')) {
      api.listarItens(campanha.id).then(setItens).catch(() => {});
      api.listarLeques(campanha.id).then(setLeques).catch(() => {});
    }
    if (tudo || eventos.some((e) => e.tabela === 'fichas')) api.listarFichas(campanha.id, 'jogador').then(setAgentes).catch(() => {});
  });

  const fechar = () => setJanela(null);

  async function salvar(item) {
    const salvo = item.id ? await api.atualizarItem(item.id, item) : await api.criarItem(campanha.id, item);
    setItens((lista) => (item.id ? lista.map((i) => (i.id === salvo.id ? salvo : i)) : [salvo, ...lista]));
    return salvo;
  }

  async function entregar(item, fichaId) {
    try {
      setErro('');
      const salvo = await entregarItem(item, fichaId);
      setItens((lista) => lista.map((i) => (i.id === salvo.id ? salvo : i)));
      setJanela({ modo: 'ver', item: salvo });
    } catch (e) {
      setErro(e.message);
    }
  }

  async function recolher(item) {
    try {
      setErro('');
      await tirarDoDono(item.dados.dono);
      const salvo = await salvar({ ...item, dados: { ...item.dados, dono: null } });
      setJanela({ modo: 'ver', item: salvo });
    } catch (e) {
      setErro(e.message);
    }
  }

  async function excluir(item) {
    const aviso = item.dados.dono ? ` A cópia que está com ${item.dados.dono.nome} continua na ficha.` : '';
    if (!(await confirmar({ titulo: 'Apagar do catálogo?', texto: `“${item.nome}” será apagado.${aviso} Isso não pode ser desfeito.`, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirItem(item.id);
      setItens((lista) => lista.filter((i) => i.id !== item.id));
      fechar();
      if (lequeDe(item)) desfazerSeSobrar(lequeDe(item), item.id);
    } catch (e) {
      setErro(e.message);
    }
  }

  /* ---------- Leques (montes de cartas) ---------- */
  // A mesa muda na hora; o servidor grava em seguida, numa fila (na ordem em que o mestre mexeu).
  // Leque novo nasce com um id provisório (negativo) até o servidor devolver o de verdade.
  const lequeDe = (item) => {
    const id = item?.dados.lequeId;
    return id && leques.some((l) => l.id === id) ? id : null;
  };
  const filaLeques = useRef(Promise.resolve());
  const idsReais = useRef(new Map());   // provisório → id do servidor
  const idReal = (id) => idsReais.current.get(id) ?? id;
  const emFila = (tarefa) => {
    filaLeques.current = filaLeques.current
      .then(tarefa)
      .catch((e) => setErro(`Não foi possível salvar o leque: ${e.message}`));
    return filaLeques.current;
  };

  // Troca o leque de algumas cartas na tela (e no ref, para o resto do mesmo gesto já ver)
  function trocarNaTela(ids, lequeId) {
    const nova = (itensRef.current ?? []).map((i) => (ids.includes(i.id) ? { ...i, dados: { ...i.dados, lequeId } } : i));
    itensRef.current = nova;
    setItens(nova);
  }
  // Grava o leque das cartas (o que estiver na tela na hora de gravar)
  const gravarCartas = (ids) => emFila(async () => {
    for (const id of ids) {
      const atual = (itensRef.current ?? []).find((i) => i.id === id);
      if (!atual) continue;
      const lequeId = atual.dados.lequeId ? idReal(atual.dados.lequeId) : null;
      if (lequeId != null && lequeId < 0) continue;   // o leque ainda não existe no servidor
      await api.atualizarItem(id, { ...atual, dados: { ...atual.dados, lequeId } });
    }
  });
  const moverPara = (ids, lequeId) => { trocarNaTela(ids, lequeId); gravarCartas(ids); };

  function tirarLequeDaTela(lequeId) {
    setLeques((lista) => lista.filter((l) => l.id !== lequeId));
    setLequeAberto((aberto) => (aberto === lequeId ? null : aberto));
  }

  // Um leque com uma carta só (ou nenhuma) deixa de existir: a carta que sobrou volta para a mesa
  function desfazerSeSobrar(lequeId, semItemId) {
    const restantes = (itensRef.current ?? []).filter((i) => i.dados.lequeId === lequeId && i.id !== semItemId).map((i) => i.id);
    if (restantes.length > 1) return;
    moverPara(restantes, null);
    tirarLequeDaTela(lequeId);
    emFila(() => api.excluirLeque(idReal(lequeId)).catch(() => {}));
  }

  async function desfazerLeque(lequeId) {
    const leque = leques.find((l) => l.id === lequeId);
    if (!(await confirmar({ titulo: 'Desfazer o leque?', texto: `As cartas de “${leque?.nome || 'leque sem nome'}” voltam soltas para a mesa.`, confirmar: 'Desfazer' }))) return;
    moverPara((itensRef.current ?? []).filter((x) => x.dados.lequeId === lequeId).map((x) => x.id), null);
    tirarLequeDaTela(lequeId);
    emFila(() => api.excluirLeque(idReal(lequeId)));
  }

  async function salvarLeque(leque) {
    await filaLeques.current;   // um leque recém-criado precisa do id de verdade antes
    const id = idReal(leque.id);
    const salvo = await api.atualizarLeque(id, { ...leque, id });
    setLeques((lista) => lista.map((l) => (l.id === salvo.id || l.id === leque.id ? salvo : l)));
    fechar();
  }

  // Soltou uma carta arrastada: sobre outra (novo leque), sobre um monte (entra nele) ou fora do leque aberto (sai)
  function soltarCarta(id, alvo, origem) {
    const item = (itensRef.current ?? []).find((i) => i.id === id);
    if (!item) return;
    const antigo = lequeDe(item);
    setErro('');
    if (origem === 'leque') {
      if (alvo?.startsWith('item:')) return;   // soltou sobre outra carta do leque: fica nele
      moverPara([item.id], null);
      if (antigo) desfazerSeSobrar(antigo, item.id);
      return;
    }
    if (!alvo) return;
    const [tipoAlvo, idAlvo] = alvo.split(':');
    if (tipoAlvo === 'leque') {
      const lequeId = Number(idAlvo);
      if (lequeId === antigo) return;
      moverPara([item.id], lequeId);
      if (antigo) desfazerSeSobrar(antigo, item.id);
      return;
    }
    if (tipoAlvo !== 'item') return;
    const outro = (itensRef.current ?? []).find((i) => i.id === Number(idAlvo));
    if (!outro) return;
    // O leque aparece já; o servidor cria em seguida e o id provisório vira o de verdade
    const provisorio = -Date.now();
    const leque = { id: provisorio, nome: '', dados: { cena: null, sessaoId: outro.dados.sessaoId ?? item.dados.sessaoId ?? null } };
    setLeques((lista) => [...lista, leque]);
    trocarNaTela([outro.id, item.id], provisorio);
    if (antigo) desfazerSeSobrar(antigo, item.id);
    setJanela({ modo: 'leque', leque, novo: true });
    emFila(async () => {
      const criado = await api.criarLeque(campanha.id, { nome: leque.nome, dados: leque.dados });
      idsReais.current.set(provisorio, criado.id);
      setLeques((lista) => lista.map((l) => (l.id === provisorio ? criado : l)));
      trocarNaTela((itensRef.current ?? []).filter((i) => i.dados.lequeId === provisorio).map((i) => i.id), criado.id);
      setLequeAberto((aberto) => (aberto === provisorio ? criado.id : aberto));
    });
    gravarCartas([outro.id, item.id]);
  }
  const arrasto = useArrastarCartas({ ativo: mestre, onSoltar: soltarCarta });

  const cenas = missoes.flatMap((m) => (m.dados.cenas ?? []).map((c, n) => ({
    valor: `${m.id}:${c.id}`, rotulo: c.nome || `Cena ${n + 1}`, detalhe: m.nome,
  })));
  const detalhesDe = (leque) => detalhesDoLeque(leque, { sessoes, cenas });

  const termo = normalizar(busca.trim());
  const sessaoDe = (i) => i.dados.sessaoId ?? leques.find((l) => l.id === lequeDe(i))?.dados.sessaoId ?? null;
  const lequeCombina = (id) => {
    const l = leques.find((x) => x.id === id);
    return Boolean(termo && l && normalizar(l.nome ?? '').includes(termo));
  };
  const visiveis = (itens ?? []).filter((i) =>
    (tipo === 'todos' || i.dados.tipo === tipo)
    && (!sessaoFiltro || String(sessaoDe(i)) === sessaoFiltro)
    && (!termo || normalizar(i.nome).includes(termo) || lequeCombina(lequeDe(i))));
  const tiposUsados = Object.entries(TIPOS_DE_ITEM).filter(([id]) => itens?.some((i) => i.dados.tipo === id));
  const sessoesUsadas = sessoes.filter((s) => (itens ?? []).some((i) => sessaoDe(i) === s.id));

  // A mesa: cartas soltas e montes, na ordem em que aparecem (o monte entra no lugar da 1ª carta dele)
  const mesa = [];
  const montes = new Map();
  const meusAtivos = mestre ? [] : meus;
  const pessoalDe = (item) => (lequeDe(item) ? null : meusAtivos.find((l) => l.itemIds.includes(item.id)) ?? null);
  for (const item of visiveis) {
    const lequeId = lequeDe(item) ?? pessoalDe(item)?.id;
    if (!lequeId) { mesa.push({ item }); continue; }
    if (!montes.has(lequeId)) {
      const monte = { leque: leques.find((l) => l.id === lequeId) ?? meusAtivos.find((l) => l.id === lequeId), itens: [] };
      montes.set(lequeId, monte);
      mesa.push(monte);
    }
    montes.get(lequeId).itens.push(item);
  }
  // No leque aberto vão todas as cartas dele que a conta vê (não só as do filtro)
  const aberto = leques.find((l) => l.id === lequeAberto) ?? meusAtivos.find((l) => l.id === lequeAberto);
  const abertoPessoal = Boolean(aberto && meusAtivos.includes(aberto));
  const cartasDoAberto = aberto ? (itens ?? []).filter((i) => (abertoPessoal ? pessoalDe(i)?.id === aberto.id : lequeDe(i) === aberto.id)) : [];
  const cartasLivres = (itens ?? []).filter((i) => !lequeDe(i));
  const voando = arrasto.atual?.origem === 'mesa' ? arrasto.atual : null;

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Itens</h1>
        {itens && <span className={styles.contagem}>{itens.length}</span>}
        <div className={styles.acoesTopo}>
          {mestre && temLivro && (
            <button type="button" className={styles.secundario} onClick={() => setJanela({ modo: 'livro' })}>+ Do livro</button>
          )}
          {mestre && <button type="button" className={styles.novo} onClick={() => setJanela({ modo: 'novo', item: ITEM_NOVO })}>+ Novo item</button>}
        </div>
      </header>

      <p className={styles.dica}>
        {mestre
          ? <>As cartas dos itens que o grupo ganha. Abra uma carta para <b>entregar</b> a um agente (ela vai para o inventário dele) ou <b>liberar</b> para os jogadores verem.</>
          : 'Os itens que o mestre mostrou ao grupo e os que estão com o seu agente.'}
      </p>

      {erro && <p className="erro">{erro}</p>}
      {!itens && !erro && <p className={styles.dica}>Carregando…</p>}

      {itens?.length > 0 && (
        <div className={styles.barra}>
          <div className={styles.filtros} role="tablist" aria-label="Filtrar por tipo">
            <button type="button" role="tab" aria-selected={tipo === 'todos'} onClick={() => setTipo('todos')}>Todos</button>
            {tiposUsados.map(([id, nome]) => (
              <button key={id} type="button" role="tab" aria-selected={tipo === id} onClick={() => setTipo(id)}>{nome}</button>
            ))}
          </div>
          {!mestre && itens?.length > 1 && (
            <button type="button" className={styles.novo} onClick={() => setJanela({ modo: 'meuLeque', leque: { nome: '', itemIds: [] } })}>+ Meu leque</button>
          )}
          <input
            type="search"
            className={styles.busca}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar item…"
            aria-label="Buscar item"
          />
          {sessoesUsadas.length > 0 && (
            <Seletor
              className={styles.filtroSessao}
              valor={sessaoFiltro}
              rotulo="Filtrar por sessão"
              opcoes={[{ valor: '', rotulo: 'Todas as sessões' }, ...sessoesUsadas.map((s) => ({ valor: String(s.id), rotulo: `Sessão ${s.numero}`, detalhe: s.titulo }))]}
              onMudar={setSessaoFiltro}
            />
          )}
        </div>
      )}

      {itens?.length === 0 && (
        <p className={styles.vazio}>Nenhum item ainda. Crie o primeiro ou traga um do livro.</p>
      )}

      {mestre && itens?.length > 1 && !leques.length && (
        <p className={styles.dica}>Arraste uma carta sobre outra para juntar as duas num leque.</p>
      )}

      <ul className={styles.cartas}>
        {mesa.map((entrada) => (entrada.leque ? (
          <li key={`leque-${entrada.leque.id}`}>
            <MonteDeCartas
              leque={entrada.leque}
              itens={entrada.itens}
              detalhes={detalhesDe(entrada.leque)}
              sobre={voando?.sobre === `leque:${entrada.leque.id}`}
              onAbrir={() => setLequeAberto(entrada.leque.id)}
            />
          </li>
        ) : (
          <li
            key={entrada.item.id}
            className={styles.cartaSolta}
            data-alvo={`item:${entrada.item.id}`}
            data-voando={voando?.id === entrada.item.id || undefined}
            data-sobre={voando && voando.sobre === `item:${entrada.item.id}` ? true : undefined}
            style={voando?.id === entrada.item.id ? { transform: `translate(${voando.dx}px, ${voando.dy}px) rotate(-3deg) scale(1.04)` } : undefined}
            {...arrasto.pegar(entrada.item.id, 'mesa')}
          >
            <CartaItem item={entrada.item} onAbrir={() => setJanela({ modo: 'ver', item: entrada.item })} />
          </li>
        )))}
      </ul>

      {aberto && cartasDoAberto.length > 0 && (
        <LequeAberto
          leque={aberto}
          itens={cartasDoAberto}
          detalhes={abertoPessoal ? [] : detalhesDe(aberto)}
          mestre={mestre}
          pessoal={abertoPessoal}
          arrasto={arrasto}
          onAbrirCarta={(item) => setJanela({ modo: 'ver', item })}
          onFechar={() => setLequeAberto(null)}
          onEditar={() => setJanela(abertoPessoal ? { modo: 'meuLeque', leque: aberto } : { modo: 'leque', leque: aberto })}
          onDesfazer={() => {
            if (!abertoPessoal) { desfazerLeque(aberto.id); return; }
            gravarMeus(meus.filter((l) => l.id !== aberto.id));
            setLequeAberto(null);
          }}
        />
      )}

      {/* Uma janela só: trocar de "livro" para "novo" (ou "ver" para "editar") não fecha e reabre */}
      <Modal
        aberto={Boolean(janela)}
        onFechar={fechar}
        largura={{ ver: '760px', livro: '620px' }[janela?.modo] ?? '820px'}
        classeCaixa={styles.caixa}
        sobretitulo={janela?.modo === 'ver' ? 'Item da campanha' : undefined}
        titulo={{ novo: 'Novo item', editar: 'Editar item', livro: 'Trazer do livro', leque: janela?.novo ? 'Novo leque' : 'Editar leque', meuLeque: janela?.leque?.id ? 'Editar meu leque' : 'Meu leque' }[janela?.modo]}
      >
        {janela?.modo === 'meuLeque' && (
          <FormLequePessoal
            key={janela.leque.id ?? 'novo'}
            inicial={janela.leque}
            cartas={cartasLivres.concat((itens ?? []).filter((i) => janela.leque.itemIds?.includes(i.id) && lequeDe(i)))}
            onCancelar={fechar}
            onSalvar={(l) => {
              const id = l.id ?? `p${Date.now().toString(36)}`;
              // Uma carta fica em um leque pessoal só: sai dos outros
              const outros = meus.filter((x) => x.id !== id).map((x) => ({ ...x, itemIds: x.itemIds.filter((n) => !l.itemIds.includes(n)) })).filter((x) => x.itemIds.length >= 2);
              gravarMeus([...outros, { id, nome: l.nome, dados: {}, itemIds: l.itemIds }]);
              fechar();
            }}
          />
        )}
        {janela?.modo === 'leque' && (
          <FormLeque
            key={janela.leque.id}
            inicial={janela.leque}
            cenas={cenas}
            sessoes={sessoes}
            onCancelar={fechar}
            onSalvar={salvarLeque}
          />
        )}
        {janela?.modo === 'ver' && (
          <DetalheItem
            item={janela.item}
            sessoes={sessoes}
            agentes={agentes}
            mestre={mestre}
            onLiberar={async () => {
              try {
                const salvo = await salvar({ ...janela.item, dados: { ...janela.item.dados, liberado: !janela.item.dados.liberado } });
                setJanela({ modo: 'ver', item: salvo });
              } catch (e) {
                setErro(e.message);
              }
            }}
            onEntregar={(fichaId) => entregar(janela.item, fichaId)}
            onRecolher={() => recolher(janela.item)}
            onEditar={() => setJanela({ modo: 'editar', item: janela.item })}
            onExcluir={() => excluir(janela.item)}
          />
        )}
        {(janela?.modo === 'novo' || janela?.modo === 'editar') && (
          <FormItem
            key={janela.item.id ?? janela.item.dados.origem ?? 'novo'}
            inicial={janela.item}
            sessoes={sessoes}
            mapas={mapas}
            onCancelar={fechar}
            onSalvar={async (item) => setJanela({ modo: 'ver', item: await salvar(item) })}
          />
        )}
        {janela?.modo === 'livro' && (
          <DoLivro onEscolher={(id) => setJanela({ modo: 'novo', item: itemDoLivro(id) })} />
        )}
      </Modal>
    </section>
  );
}

function DetalheItem({ item, sessoes, agentes, mestre, onLiberar, onEntregar, onRecolher, onEditar, onExcluir }) {
  const { rolar } = useRolagem();
  const [verNota, setVerNota] = useState(false);
  const [entregando, setEntregando] = useState(false);
  const [varios, setVarios] = useState(false);   // janela "entregar a vários"
  const [marcados, setMarcados] = useState([]);
  const [resultado, setResultado] = useState('');
  const { dados } = item;
  const sessao = sessoes.find((s) => s.id === dados.sessaoId);
  const dono = dados.dono;
  const opcoesAgente = agentes
    .filter((a) => a.id !== dono?.fichaId)
    .map((a) => ({ valor: String(a.id), rotulo: a.nome }));

  async function entregarAVarios() {
    setEntregando(true);
    try {
      const n = await copiarParaAgentes(item, marcados);
      setResultado(`${n} ${n === 1 ? 'agente recebeu' : 'agentes receberam'} uma cópia.`);
      setVarios(false);
      setMarcados([]);
    } catch (e) {
      setResultado(e.message);
    }
    setEntregando(false);
  }

  async function entregarA(id) {
    setEntregando(true);
    await onEntregar(Number(id));
    setEntregando(false);
  }

  return (
    <div className={styles.detalhe}>
      <CartaItem item={item} grande />

      <div className={styles.painel}>
        <h2 className={styles.nomeDetalhe}>{item.nome}</h2>

        {/* A carta mostra só o começo; aqui vai o texto inteiro */}
        {dados.descricao && <p className={styles.descricaoDetalhe}>{dados.descricao}</p>}
        {dados.paranormal?.custo && <p className={styles.custoDetalhe}>Custo: {dados.paranormal.custo}</p>}

        <dl className={styles.fatos}>
          <div>
            <dt>Com quem está</dt>
            <dd>{dono ? dono.nome : 'No cofre da Ordem'}</dd>
          </div>
          <div>
            <dt>Achado em</dt>
            <dd>{[dados.mapaNome, sessao && `Sessão ${sessao.numero}${sessao.titulo ? ` · ${sessao.titulo}` : ''}`].filter(Boolean).join(' · ') || '—'}</dd>
          </div>
        </dl>

        {mestre && (
          <label className={styles.liberar}>
            <input type="checkbox" checked={Boolean(dados.liberado)} onChange={onLiberar} />
            Liberado para os jogadores verem
          </label>
        )}

        {mestre && <div className={styles.campo}>
          <span>{dono ? 'Passar para' : 'Entregar a'}</span>
          {opcoesAgente.length ? (
            <Seletor
              rotulo="Entregar a um agente"
              valor=""
              placeholder={entregando ? 'Entregando…' : 'Escolher agente…'}
              opcoes={opcoesAgente}
              desativado={entregando}
              onMudar={entregarA}
            />
          ) : (
            <small className={styles.ajuda}>{agentes.length ? 'Só há um agente, e ele já está com o item.' : 'Crie a ficha de um jogador para entregar.'}</small>
          )}
          {agentes.length > 1 && (
            <button type="button" className={styles.secundario} onClick={() => { setResultado(''); setVarios(true); }}>
              Entregar a vários…
            </button>
          )}
          {resultado && <small className={styles.ajuda}>{resultado}</small>}
        </div>}

        {varios && (
          <Modal aberto onFechar={() => setVarios(false)} titulo={`Entregar “${item.nome}”`} largura="420px">
            <div className={styles.campo}>
              <label className={styles.marcar}>
                <input
                  type="checkbox"
                  checked={marcados.length === agentes.length}
                  onChange={(e) => setMarcados(e.target.checked ? agentes.map((a) => a.id) : [])}
                />
                Todos os agentes
              </label>
              {agentes.map((a) => (
                <label key={a.id} className={styles.marcar}>
                  <input
                    type="checkbox"
                    checked={marcados.includes(a.id)}
                    onChange={(e) => setMarcados((m) => (e.target.checked ? [...m, a.id] : m.filter((x) => x !== a.id)))}
                  />
                  {a.nome}
                </label>
              ))}
              <small className={styles.ajuda}>Cada agente marcado recebe uma cópia no inventário. O item continua um só no catálogo.</small>
            </div>
            <div className={styles.botoes}>
              <button type="button" className={styles.secundario} onClick={() => setVarios(false)}>Cancelar</button>
              <button type="button" className={styles.primario} disabled={!marcados.length || entregando} onClick={entregarAVarios}>
                {entregando ? 'Entregando…' : 'Entregar'}
              </button>
            </div>
          </Modal>
        )}

        <div className={styles.botoes}>
          {temDano(item) && (
            <button
              type="button"
              className={styles.primario}
              onClick={() => rolar(pedidoDano({ nome: item.nome, danos: dados.danos }, { subtitulo: 'Dano do item' }))}
            >
              Rolar dano
            </button>
          )}
          {mestre && dono && <button type="button" className={styles.secundario} onClick={onRecolher}>Recolher ao cofre</button>}
          {mestre && <button type="button" className={styles.secundario} onClick={onEditar}>Editar</button>}
          {mestre && <button type="button" className={styles.perigo} onClick={onExcluir}>Apagar</button>}
          {/* Na mesma linha (a janela cabe na tela sem rolar); o texto abre logo abaixo */}
          {mestre && dados.notaMestre && (
            <button type="button" className={styles.secundario} onClick={() => setVerNota((v) => !v)} aria-expanded={verNota}>
              {verNota ? 'Esconder nota' : 'Nota do mestre'}
            </button>
          )}
        </div>

        {mestre && dados.notaMestre && verNota && (
          <div className={styles.nota}>
            <p>{dados.notaMestre}</p>
          </div>
        )}

        {mestre && dono && (
          <small className={styles.ajuda}>
            Editar a carta não muda a cópia que já está na ficha. Para atualizar, recolha e entregue de novo.
          </small>
        )}
      </div>
    </div>
  );
}
