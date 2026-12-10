import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Modal from '../../../../components/Modal/Modal';
import { confirmar } from '../../../../components/Confirmar/Confirmar';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import { pedidoDeAbrir } from '../../visao';
import FormPuzzle from './FormPuzzle';
import MesaPuzzle from './MesaPuzzle';
import { MODOS, nomeDoTipo, PUZZLE_NOVO, situacao } from './puzzle';
import { IconeAberto, IconeCadeado, IconeOlho } from './Icones';
import styles from './Puzzles.module.scss';

/**
 * Puzzles: o mestre monta (rascunho → liberar) e o grupo resolve ao vivo.
 * PC/tablet: a lista à esquerda e a mesa do puzzle aberto à direita (cada uma rola por dentro).
 * Celular: a lista, e o puzzle aberto no lugar dela.
 */
export default function Puzzles({ campanha }) {
  const mestre = campanha.papel === 'mestre';
  const location = useLocation();
  const [puzzles, setPuzzles] = useState(null);
  const [aberto, setAberto] = useState(null);   // id do puzzle na mesa
  const [form, setForm] = useState(null);       // puzzle sendo montado/editado
  const [erro, setErro] = useState('');
  // Mestre: as cenas do Roteiro, para o selo "Missão · Cena" na lista
  const [cenas, setCenas] = useState({});
  useEffect(() => {
    if (!mestre) return;
    api.listarMissoes(campanha.id).then((missoes) => setCenas(Object.fromEntries(missoes.flatMap((m) => (m.dados.cenas ?? [])
      .map((c, n) => [`${m.id}:${c.id}`, `${m.nome} · ${c.nome || `Cena ${n + 1}`}`]))))).catch(() => {});
  }, [mestre, campanha.id]);

  useEffect(() => {
    const efeito = { ativo: true };
    api.listarPuzzles(campanha.id)
      .then((lista) => efeito.ativo && setPuzzles(lista))
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  // ?abrir=7 (o aviso de puzzle novo): abre esse — também quando já se está na aba
  const carregou = Boolean(puzzles);
  useEffect(() => {
    if (!carregou || !location.search.includes('abrir')) return;
    const pedido = pedidoDeAbrir();
    if (pedido) setAberto(pedido);
  }, [carregou, location.key, location.search]);

  // Ao vivo: cada tentativa, trava ou puzzle liberado chega na hora
  useAoMudar(campanha.id, ['puzzles'], async (eventos) => {
    const ids = [...new Set(eventos.map((e) => e.id))];
    if (eventos.some((e) => e.tabela === '*') || ids.includes(null)) {
      api.listarPuzzles(campanha.id).then(setPuzzles).catch(() => {});
      return;
    }
    for (const id of ids) {
      const novo = await api.buscarPuzzle(id).catch(() => null);
      setPuzzles((lista) => {
        if (!lista) return lista;
        if (!novo) return lista.filter((p) => p.id !== id);
        return lista.some((p) => p.id === id) ? lista.map((p) => (p.id === id ? novo : p)) : [novo, ...lista];
      });
    }
  }, { esperar: false });

  const trocar = (salvo) => setPuzzles((lista) => {
    const existe = lista.some((p) => p.id === salvo.id);
    return existe ? lista.map((p) => (p.id === salvo.id ? salvo : p)) : [salvo, ...lista];
  });

  async function salvar(puzzle) {
    const corpo = { nome: puzzle.nome, dados: puzzle.dados };
    const salvo = puzzle.id ? await api.atualizarPuzzle(puzzle.id, corpo) : await api.criarPuzzle(campanha.id, corpo);
    trocar(salvo);
    setAberto(salvo.id);
    setForm(null);
  }

  async function apagar(puzzle) {
    if (!(await confirmar({ titulo: 'Apagar o puzzle?', texto: `“${puzzle.nome}” e as tentativas dele serão apagados. Isso não pode ser desfeito.`, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirPuzzle(puzzle.id);
      setPuzzles((lista) => lista.filter((p) => p.id !== puzzle.id));
      setAberto(null);
    } catch (e) {
      setErro(e.message);
    }
  }

  const atual = puzzles?.find((p) => p.id === aberto) ?? null;

  return (
    <section className={`${styles.pagina} ${atual ? styles.comMesa : ''}`}>
      <header className={styles.topo}>
        <h1>Puzzles</h1>
        {puzzles && <span className={styles.contagem}>{puzzles.length}</span>}
        {mestre && (
          <button type="button" className={styles.novo} onClick={() => setForm(PUZZLE_NOVO)}>+ Novo puzzle</button>
        )}
      </header>

      {erro && <p className="erro">{erro}</p>}
      {!puzzles && !erro && <p className={styles.dica}>Carregando…</p>}

      {puzzles && (
        <div className={styles.corpo}>
          <ul className={styles.lista}>
            {puzzles.length === 0 && (
              <li className={styles.vazio}>
                {mestre ? 'Nenhum puzzle ainda. Monte o primeiro: ele fica em rascunho até você liberar.' : 'Nenhum puzzle por enquanto. Quando o mestre liberar um, ele aparece aqui.'}
              </li>
            )}
            {puzzles.map((p) => {
              const s = situacao(p, mestre);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className={`${styles.itemLista} ${p.id === aberto ? styles.ativo : ''}`}
                    onClick={() => setAberto(p.id)}
                    aria-current={p.id === aberto || undefined}
                  >
                    <span className={`${styles.icone} ${styles[s.id]}`}>
                      {s.id === 'resolvido' ? <IconeAberto tamanho={18} /> : s.id === 'rascunho' ? <IconeOlho tamanho={18} /> : <IconeCadeado tamanho={18} />}
                    </span>
                    <span className={styles.nomeLista}>{p.nome}</span>
                    <small>
                      {nomeDoTipo(p.dados.tipo)} · {MODOS[p.dados.modo]?.nome ?? 'Do grupo'}
                    </small>
                    {p.dados.ligacao && cenas[`${p.dados.ligacao.missaoId}:${p.dados.ligacao.cenaId}`] && (
                      <small className={styles.seloCena}>{cenas[`${p.dados.ligacao.missaoId}:${p.dados.ligacao.cenaId}`]}</small>
                    )}
                    <span className={`${styles.situacao} ${styles[s.id]}`}>{s.nome}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className={styles.areaMesa}>
            {atual ? (
              <MesaPuzzle
                key={atual.id}
                puzzle={atual}
                campanha={campanha}
                mestre={mestre}
                onMudou={trocar}
                onEditar={() => setForm(atual)}
                onApagar={() => apagar(atual)}
                onVoltar={() => setAberto(null)}
              />
            ) : (
              puzzles.length > 0 && <p className={styles.escolher}>Escolha um puzzle na lista.</p>
            )}
          </div>
        </div>
      )}

      <Modal
        aberto={Boolean(form)}
        onFechar={() => setForm(null)}
        largura="720px"
        classeCaixa={styles.caixa}
        titulo={form?.id ? 'Editar puzzle' : 'Novo puzzle'}
      >
        {form && <FormPuzzle key={form.id ?? 'novo'} campanhaId={campanha.id} inicial={form} onSalvar={salvar} onCancelar={() => setForm(null)} />}
      </Modal>
    </section>
  );
}
