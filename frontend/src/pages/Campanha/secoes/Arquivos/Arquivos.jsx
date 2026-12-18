import { useEffect, useState } from 'react';
import Modal from '../../../../components/Modal/Modal';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import { ARQUIVO_NOVO, estadoDo, porCaso } from './regras';
import FormArquivo from './FormArquivo';
import Pasta from './Pasta';
import Terminal from './Terminal';
import VerArquivo from './VerArquivo';
import { lerVisao, pedidoDeAbrir, useVisao } from '../../visao';
import styles from './Arquivos.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

// A lista guarda só o resumo; o conteúdo (pesado) é buscado ao abrir
const semConteudo = ({ conteudo: _conteudo, ...resto }) => resto;

/**
 * Armazém de arquivos da campanha, em pastas por caso.
 * Visão do mestre: tudo, inclusive o que está oculto, com as ações.
 * Visão dos jogadores (para a tela da mesa): só o que foi liberado; o trancado pede a senha no terminal.
 */
export default function Arquivos({ campanha }) {
  const [arquivos, setArquivos] = useState(null);
  const [sessoes, setSessoes] = useState([]);
  const [agentes, setAgentes] = useState([]);   // para escolher quem recebe (só o mestre)
  const [escolhendo, setEscolhendo] = useState(null);   // arquivo cujos agentes estão sendo escolhidos
  const [marcados, setMarcados] = useState([]);
  const [erro, setErro] = useState('');
  const [visao, trocarVisao, podeTrocarVisao] = useVisao(campanha.id);
  // { modo: 'ver' | 'terminal' | 'form', arquivo }
  const [janela, setJanela] = useState(null);
  const mestre = visao === 'mestre';

  useEffect(() => {
    const efeito = { ativo: true };
    Promise.all([
      api.listarArquivos(campanha.id),
      api.listarSessoes(campanha.id).catch(() => []),
      api.listarFichas(campanha.id, 'jogador').catch(() => []),
    ])
      .then(([a, s, f]) => {
        if (!efeito.ativo) return;
        setArquivos(a);
        setSessoes(s);
        setAgentes(f);
        // ?abrir=7 (vindo de um pino do mapa): abre esse arquivo (trancado → terminal, para os jogadores)
        const pedido = pedidoDeAbrir();
        const ehMestre = lerVisao(campanha.id) === 'mestre';
        const alvo = a.find((x) => x.id === pedido && (ehMestre || x.dados.liberado));
        if (alvo) setJanela({ modo: estadoDo(alvo) === 'trancado' && !ehMestre ? 'terminal' : 'ver', arquivo: alvo });
      })
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  // Tempo real: o mestre criou, liberou ou mudou um arquivo (espera fechar a janela aberta)
  useAoMudar(campanha.id, ['arquivos'], () => {
    api.listarArquivos(campanha.id).then(setArquivos).catch(() => {});
  });

  const fechar = () => setJanela(null);
  const trocarNaLista = (salvo) =>
    setArquivos((lista) => (lista.some((a) => a.id === salvo.id)
      ? lista.map((a) => (a.id === salvo.id ? semConteudo(salvo) : a))
      : [...lista, semConteudo(salvo)]));

  async function mudarDados(arquivo, parcial) {
    try {
      setErro('');
      const salvo = await api.atualizarArquivo(arquivo.id, { titulo: arquivo.titulo, dados: { ...arquivo.dados, ...parcial } });
      trocarNaLista(salvo);
      return semConteudo(salvo);
    } catch (e) {
      setErro(e.message);
      return null;
    }
  }

  function quemRecebe(arquivo) {
    const nomes = (arquivo.dados.para ?? []).map((id) => agentes.find((a) => a.id === id)?.nome).filter(Boolean);
    return nomes.length ? `Para: ${nomes.join(', ')}` : 'Escolher agentes';
  }

  function abrir(arquivo) {
    const trancado = estadoDo(arquivo) === 'trancado';
    setJanela({ modo: trancado && !mestre ? 'terminal' : 'ver', arquivo });
  }

  // A senha é conferida no servidor (o jogador nunca recebe a senha): devolve o arquivo aberto, ou null.
  // Um erro (ex.: muitas tentativas) sobe para o terminal mostrar
  async function tentarSenha(arquivo, senha) {
    setErro('');
    const r = await api.destrancarArquivo(arquivo.id, senha);
    if (!r.certo) return null;
    trocarNaLista(r.arquivo);
    return semConteudo(r.arquivo);
  }

  const destrancar = (aberto) => setJanela({ modo: 'ver', arquivo: aberto, revelado: true });

  async function editar(arquivo) {
    try {
      const completo = await api.buscarArquivo(arquivo.id);
      setJanela({ modo: 'form', arquivo: { ...completo, dados: { ...ARQUIVO_NOVO.dados, ...completo.dados } } });
    } catch (e) {
      setErro(e.message);
    }
  }

  async function salvar(arquivo) {
    const salvo = arquivo.id
      ? await api.atualizarArquivo(arquivo.id, arquivo)
      : await api.criarArquivo(campanha.id, arquivo);
    trocarNaLista(salvo);
    setJanela({ modo: 'ver', arquivo: semConteudo(salvo) });
  }

  async function excluir(arquivo) {
    if (!(await confirmar({ titulo: 'Apagar o arquivo?', texto: `“${arquivo.titulo}” será apagado. Isso não pode ser desfeito.`, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirArquivo(arquivo.id);
      setArquivos((lista) => lista.filter((a) => a.id !== arquivo.id));
      fechar();
    } catch (e) {
      setErro(e.message);
    }
  }

  const visiveis = (arquivos ?? []).filter((a) => mestre || a.dados.liberado);
  const grupos = porCaso(visiveis);
  const casos = [...new Set((arquivos ?? []).map((a) => a.dados.caso?.trim()).filter(Boolean))];
  const sessaoDe = (a) => sessoes.find((s) => s.id === a.dados.sessaoId);
  const ocultos = (arquivos ?? []).filter((a) => !a.dados.liberado).length;

  const atual = janela?.arquivo;

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Arquivos</h1>
        {arquivos && <span className={styles.contagem}>{visiveis.length}</span>}

        <div className={styles.acoesTopo}>
          {podeTrocarVisao && <div className={styles.visao} role="radiogroup" aria-label="Visão">
            <button type="button" role="radio" aria-checked={mestre} onClick={() => trocarVisao('mestre')}>Mestre</button>
            <button type="button" role="radio" aria-checked={!mestre} onClick={() => trocarVisao('jogadores')}>Jogadores</button>
          </div>}
          {mestre && (
            <button type="button" className={styles.novo} onClick={() => setJanela({ modo: 'form', arquivo: ARQUIVO_NOVO })}>
              + Novo arquivo
            </button>
          )}
        </div>
      </header>

      <p className={styles.dica}>
        {mestre
          ? <>Você vê tudo, inclusive {ocultos === 1 ? '1 arquivo oculto' : `${ocultos} arquivos ocultos`}. Libere durante a sessão; o que tiver senha os jogadores destrancam no terminal. Antes de virar a tela para a mesa, troque para <b>Jogadores</b>.</>
          : <>Arquivos liberados para o grupo. Pastas trancadas pedem a senha.</>}
      </p>

      {erro && <p className="erro">{erro}</p>}
      {!arquivos && !erro && <p className={styles.dica}>Carregando…</p>}

      {arquivos && visiveis.length === 0 && (
        <p className={styles.vazio}>
          {mestre ? 'Nenhum arquivo ainda. Crie o primeiro.' : 'Nenhum arquivo liberado ainda.'}
        </p>
      )}

      {/* Os casos rolam juntos por dentro (a página não rola) */}
      <div className={styles.casos}>
      {grupos.map(([caso, lista]) => (
        <section key={caso || '-'} className={styles.caso}>
          <h2>
            {caso || 'Sem caso'}
            <small>{lista.length} {lista.length === 1 ? 'arquivo' : 'arquivos'}</small>
          </h2>
          <ul className={styles.pastas}>
            {lista.map((a) => (
              <li key={a.id}>
                <Pasta arquivo={a} sessao={sessaoDe(a)} onAbrir={() => abrir(a)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      </div>

      <Modal
        aberto={Boolean(janela)}
        onFechar={fechar}
        largura={{ terminal: '620px', form: '720px' }[janela?.modo] ?? '880px'}
        classeCaixa={`${styles.caixa} ${janela?.revelado ? styles.revelado : ''}`}
        titulo={janela?.modo === 'form' ? (atual?.id ? 'Editar arquivo' : 'Novo arquivo') : undefined}
      >
        {janela?.modo === 'terminal' && (
          <Terminal key={atual.id} arquivo={atual} onTentar={(senha) => tentarSenha(atual, senha)} onDestrancar={destrancar} />
        )}

        {janela?.modo === 'ver' && (
          <VerArquivo
            key={atual.id}
            arquivo={atual}
            sessao={sessaoDe(atual)}
            mestre={mestre}
            acoes={(
              <div className={styles.botoes}>
                <button
                  type="button"
                  className={styles.primario}
                  onClick={async () => {
                    const salvo = await mudarDados(atual, { liberado: !atual.dados.liberado, para: [] });
                    if (salvo) setJanela({ modo: 'ver', arquivo: salvo });
                  }}
                >
                  {atual.dados.liberado ? 'Esconder dos jogadores' : 'Liberar para todos os jogadores'}
                </button>
                <button
                  type="button"
                  className={styles.secundario}
                  onClick={() => { setMarcados(atual.dados.para ?? []); setEscolhendo(atual); }}
                >
                  {quemRecebe(atual)}
                </button>
                <button type="button" className={styles.secundario} onClick={() => editar(atual)}>Editar</button>
                <button type="button" className={styles.perigo} onClick={() => excluir(atual)}>Apagar</button>
              </div>
            )}
          />
        )}

        {escolhendo && (
          <Modal aberto onFechar={() => setEscolhendo(null)} titulo="Quem recebe este arquivo?" largura="420px">
            <div className={styles.grupo}>
              {agentes.length === 0 && <p className={styles.ajuda}>Nenhum agente na campanha ainda.</p>}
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
              <p className={styles.ajuda}>Só os agentes marcados veem o arquivo; os outros nem sabem que ele existe. Sem ninguém marcado, vale para todos.</p>
            </div>
            <div className={styles.botoes}>
              <button type="button" className={styles.secundario} onClick={() => setEscolhendo(null)}>Cancelar</button>
              <button
                type="button"
                className={styles.primario}
                onClick={async () => {
                  const salvo = await mudarDados(escolhendo, { liberado: true, para: marcados });
                  setEscolhendo(null);
                  if (salvo) setJanela({ modo: 'ver', arquivo: salvo });
                }}
              >
                Liberar
              </button>
            </div>
          </Modal>
        )}

        {janela?.modo === 'form' && (
          <FormArquivo
            key={atual.id ?? 'novo'}
            inicial={atual}
            casos={casos}
            sessoes={sessoes}
            onSalvar={salvar}
            onCancelar={fechar}
          />
        )}
      </Modal>
    </section>
  );
}
