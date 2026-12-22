import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { StatusBadge } from '../../../../components';
import ExcluirCampanha from '../../../../components/ExcluirCampanha/ExcluirCampanha';
import EscolherFundo from '../../../../components/EscolherFundo/EscolherFundo';
import { AjusteEnquadre, ENQUADRE_PADRAO, ImagemEnquadrada } from '../../../../components/Enquadre/Enquadre';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import { reduzirDocumento } from '../../../../services/imagem';
import { formatarData, organizarSessoes, quantoFalta } from '../Sessoes/agenda';
import ResumoSessao from '../Sessoes/ResumoSessao';
import MapaAtual from './MapaAtual';
import Envios from '../../Envios/Envios';
import styles from './VisaoGeral.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

const STATUS = [
  { valor: 'ativa', nome: 'Ativa' },
  { valor: 'pausada', nome: 'Pausada' },
  { valor: 'encerrada', nome: 'Encerrada' },
];

/**
 * Primeira tela da campanha, vista pelo mestre e pelos jogadores:
 * banner (editável), sessões (próxima, última e anteriores) e o grupo de agentes.
 * Nada de segredo do mestre aqui.
 */
export default function VisaoGeral({ campanha, onAtualizar }) {
  const [sessoes, setSessoes] = useState(null);
  const [agentes, setAgentes] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const efeito = { ativo: true };   // ignora respostas que chegam depois de sair da página
    Promise.all([api.listarSessoes(campanha.id), api.listarFichas(campanha.id, 'jogador')])
      .then(([s, f]) => {
        if (!efeito.ativo) return;
        setSessoes(s);
        setAgentes(f);
      })
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  // Tempo real: sessão nova, agente mudou (a campanha em si é recarregada pela página da campanha)
  useAoMudar(campanha.id, ['sessoes', 'fichas'], (eventos) => {
    const tudo = eventos.some((e) => e.tabela === '*');
    if (tudo || eventos.some((e) => e.tabela === 'sessoes')) api.listarSessoes(campanha.id).then(setSessoes).catch(() => {});
    if (tudo || eventos.some((e) => e.tabela === 'fichas')) api.listarFichas(campanha.id, 'jogador').then(setAgentes).catch(() => {});
  });

  return (
    <section className={styles.visao}>
      <Cabecalho campanha={campanha} onAtualizar={onAtualizar} />

      {erro && <p className="erro">{erro}</p>}
      <Envios campanha={campanha} onMudou={() => api.listarFichas(campanha.id, 'jogador').then(setAgentes).catch(() => {})} />

      <div className={styles.blocos}>
        <Sessoes campanha={campanha} sessoes={sessoes} />
        {/* Coluna da direita: o mapa onde o grupo está (se houver) e o grupo */}
        <div className={styles.coluna}>
          {campanha.papel === 'mestre' && <Mesa campanha={campanha} onAtualizar={onAtualizar} />}
          {campanha.papel === 'mestre' && <Avisos campanha={campanha} />}
          <MapaAtual campanha={campanha} agentes={agentes} />
          <Grupo agentes={agentes} />
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- */
/* Banner + descrição, com edição na própria página                 */
/* ---------------------------------------------------------------- */
function Cabecalho({ campanha, onAtualizar }) {
  const [editando, setEditando] = useState(false);

  if (editando) {
    return <EditarCampanha campanha={campanha} onFechar={() => setEditando(false)} onAtualizar={onAtualizar} />;
  }

  return (
    <header className={styles.cabecalho}>
      <div className={styles.banner}>
        {campanha.imagem && <ImagemEnquadrada src={campanha.imagem} enquadre={campanha.enquadre?.banner} />}
        <div className={styles.bannerTexto}>
          <span className={styles.sistema}>{campanha.sistema || 'Sistema livre'}</span>
          <h1 className={styles.nome}>{campanha.nome}</h1>
        </div>
        <div className={styles.bannerCanto}>
          {campanha.status && <StatusBadge status={campanha.status} />}
          {campanha.papel === 'mestre' && (
            <button type="button" className={styles.editar} onClick={() => setEditando(true)}>
              ✎ Editar
            </button>
          )}
        </div>
      </div>

      {campanha.descricao && <p className={styles.descricao}>{campanha.descricao}</p>}
    </header>
  );
}

function EditarCampanha({ campanha, onFechar, onAtualizar }) {
  const [rascunho, setRascunho] = useState({
    nome: campanha.nome,
    descricao: campanha.descricao ?? '',
    status: campanha.status || 'ativa',
    imagem: campanha.imagem ?? '',
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const navigate = useNavigate();
  const mudar = (campo, valor) => setRascunho((r) => ({ ...r, [campo]: valor }));
  // Enquadramento do banner e do fundo (arrastar + zoom nas prévias)
  const [enquadre, setEnquadre] = useState({
    banner: { ...ENQUADRE_PADRAO, ...campanha.enquadre?.banner },
    fundo: { ...ENQUADRE_PADRAO, ...campanha.enquadre?.fundo },
  });
  const enquadrar = (qual) => (novo) => setEnquadre((e) => ({ ...e, [qual]: novo }));

  // Fundo no menu: vem à parte (pode ser um GIF pesado) e só vai no salvar quando mudou
  const [fundo, setFundo] = useState(campanha.tem_fundo ? undefined : '');
  const [fundoMudou, setFundoMudou] = useState(false);
  useEffect(() => {
    if (!campanha.tem_fundo) return undefined;
    const vivo = { ok: true };
    api.fundoDaCampanha(campanha.id)
      .then((r) => vivo.ok && setFundo(r.fundo))
      .catch(() => vivo.ok && setFundo(''));
    return () => { vivo.ok = false; };
  }, [campanha.id, campanha.tem_fundo]);

  async function escolherImagem(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';   // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    try {
      setErro('');
      // Sem cortar: a imagem inteira fica guardada e o enquadre escolhe a parte que aparece
      mudar('imagem', await reduzirDocumento(arquivo, 1600, 0.82));
      enquadrar('banner')({ ...ENQUADRE_PADRAO });
    } catch (falha) {
      setErro(falha.message);
    }
  }

  async function salvar(e) {
    e.preventDefault();
    if (!rascunho.nome.trim()) return setErro('A campanha precisa de um nome.');
    try {
      setSalvando(true);
      onAtualizar(await api.atualizarCampanha(campanha.id, {
        ...rascunho,
        nome: rascunho.nome.trim(),
        enquadre,
        ...(fundoMudou && { mapa: fundo }),
      }));
      onFechar();
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <>
    <form className={styles.edicao} onSubmit={salvar}>
      {/* Prévia do banner no tamanho de verdade: arrastar enquadra, o botão troca a imagem */}
      <AjusteEnquadre
        src={rascunho.imagem}
        valor={enquadre.banner}
        onMudar={enquadrar('banner')}
        rotulo="Banner"
        className={styles.banner}
      >
        <label className={`${styles.trocarImagem} ${rascunho.imagem ? styles.trocarNoCanto : ''}`}>
          {rascunho.imagem ? 'Trocar imagem' : 'Escolher imagem'}
          <input type="file" accept="image/*" onChange={escolherImagem} aria-label="Imagem do banner" />
        </label>
      </AjusteEnquadre>
      {rascunho.imagem && (
        <button type="button" className={styles.linkAcao} onClick={() => mudar('imagem', '')}>
          Remover imagem
        </button>
      )}

      <label className={styles.campo}>
        <span>Nome</span>
        <input value={rascunho.nome} onChange={(e) => mudar('nome', e.target.value)} maxLength={80} />
      </label>

      <label className={styles.campo}>
        <span>Descrição</span>
        <textarea
          value={rascunho.descricao}
          onChange={(e) => mudar('descricao', e.target.value)}
          rows={3}
          placeholder="Do que se trata a campanha, em poucas linhas."
        />
      </label>

      <div className={styles.campo}>
        <span id="status-campanha">Status</span>
        <div className={styles.opcoes} role="radiogroup" aria-labelledby="status-campanha">
          {STATUS.map((s) => (
            <button
              key={s.valor}
              type="button"
              role="radio"
              aria-checked={rascunho.status === s.valor}
              onClick={() => mudar('status', s.valor)}
            >
              {s.nome}
            </button>
          ))}
        </div>
      </div>

      <EscolherFundo
        valor={fundo}
        cor={campanha.cor}
        onMudar={(novo) => { setFundo(novo); setFundoMudou(true); }}
        enquadre={enquadre.fundo}
        onEnquadre={enquadrar('fundo')}
      />

      {erro && <p className="erro">{erro}</p>}

      <div className={styles.botoes}>
        <button type="button" className={styles.secundario} onClick={onFechar}>Cancelar</button>
        <button type="submit" className={styles.primario} disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </div>

      {/* Zona de perigo: excluir a campanha (pede o nome digitado) */}
      <div className={styles.perigo}>
        <div>
          <b>Excluir campanha</b>
          <small>Apaga tudo, para todos, sem volta.</small>
        </div>
        <button type="button" onClick={() => setExcluindo(true)}>🗑 Excluir</button>
      </div>
    </form>
    {/* Fora do <form> de editar (a janela tem o próprio formulário) */}
    <ExcluirCampanha campanha={campanha} aberto={excluindo} onFechar={() => setExcluindo(false)} onExcluida={() => navigate('/')} />
    </>
  );
}

/* ---------------------------------------------------------------- */
/* Sessões: próxima em destaque, resumo da última e as anteriores   */
/* ---------------------------------------------------------------- */
function Sessoes({ campanha, sessoes }) {
  const linkSessoes = `/campanha/${campanha.endereco}/sessoes`;

  if (!sessoes) return <Bloco titulo="Sessões"><p className={styles.aviso}>Carregando…</p></Bloco>;

  const { proxima, ultima, anteriores } = organizarSessoes(sessoes);

  if (!sessoes.length) {
    return (
      <Bloco titulo="Sessões">
        <p className={styles.aviso}>Nenhuma sessão registrada ainda.</p>
        <Link to={linkSessoes} className={styles.linkAcao}>Registrar a primeira sessão →</Link>
      </Bloco>
    );
  }

  return (
    <Bloco titulo="Sessões" acao={<Link to={linkSessoes} className={styles.linkAcao}>Gerenciar</Link>}>
      {proxima ? (
        <article className={styles.proxima}>
          <span className={styles.etiqueta}>Próxima sessão · {quantoFalta(proxima.data)}</span>
          <b>Sessão {proxima.numero}{proxima.titulo && ` · ${proxima.titulo}`}</b>
          <time dateTime={proxima.data}>{formatarData(proxima.data)}</time>
        </article>
      ) : (
        <p className={styles.semProxima}>Nenhuma sessão marcada.</p>
      )}

      {ultima && (
        <article className={styles.ultima}>
          <span className={styles.etiqueta}>Na última sessão</span>
          <b>
            Sessão {ultima.numero}{ultima.titulo && ` · ${ultima.titulo}`}
            {ultima.data && <small> · {formatarData(ultima.data)}</small>}
          </b>
          {ultima.resumo
            ? <ResumoSessao texto={ultima.resumo} previa />
            : <p className={styles.aviso}>Sem resumo.</p>}
        </article>
      )}

      {anteriores.length > 0 && (
        <div className={styles.anteriores}>
          <span className={styles.etiqueta}>Anteriores</span>
          {anteriores.map((s) => (
            <details key={s.id}>
              <summary>
                <span>Sessão {s.numero}{s.titulo && ` · ${s.titulo}`}</span>
                {s.data && <small>{formatarData(s.data)}</small>}
              </summary>
              {s.resumo
                ? <div className={styles.resumoAnterior}><ResumoSessao texto={s.resumo} previa /></div>
                : <p className={styles.aviso}>Sem resumo.</p>}
            </details>
          ))}
        </div>
      )}
    </Bloco>
  );
}

/* ---------------------------------------------------------------- */
/* Grupo de agentes: foto, nome e jogador (só para ver)              */
/* ---------------------------------------------------------------- */
function Grupo({ agentes }) {
  return (
    <Bloco titulo="Grupo de agentes" contagem={agentes?.length}>
      {!agentes && <p className={styles.aviso}>Carregando…</p>}
      {agentes?.length === 0 && <p className={styles.aviso}>Nenhum agente no grupo ainda.</p>}
      {agentes?.length > 0 && (
        <ul className={styles.grupo}>
          {agentes.map((a) => (
            <li key={a.id}>
              <span className={styles.retrato}>
                {a.imagem ? <img src={a.imagem} alt="" /> : a.nome.charAt(0)}
              </span>
              <span className={styles.quem}>
                <b>{a.nome}</b>
                <small>{a.dados?.jogador || 'Sem jogador'}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}

/* ---------------------------------------------------------------- */
/* Mesa (só o mestre): o código para os jogadores e quem já entrou  */
/* ---------------------------------------------------------------- */
function Mesa({ campanha, onAtualizar }) {
  const [membros, setMembros] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const efeito = { ativo: true };
    api.listarMembros(campanha.id).then((m) => efeito.ativo && setMembros(m)).catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(campanha.codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      setErro('Não deu para copiar: selecione o código e copie à mão.');
    }
  }

  async function tirar(m) {
    if (!(await confirmar({ titulo: 'Tirar da campanha?', texto: `${m.nome} sai da campanha. O código muda: para voltar, só com o novo.`, confirmar: 'Tirar', perigo: true }))) return;
    try {
      const { codigo } = await api.tirarMembro(campanha.id, m.id);
      onAtualizar({ ...campanha, codigo });
      setMembros((lista) => lista.filter((x) => x.id !== m.id));
    } catch (e) {
      setErro(e.message);
    }
  }

  const jogadores = (membros ?? []).filter((m) => m.papel === 'jogador');
  return (
    <Bloco titulo="Mesa" contagem={jogadores.length}>
      <div className={styles.codigoMesa}>
        <span>Código para os jogadores</span>
        <b>{campanha.codigo}</b>
        <div>
          <button type="button" onClick={copiar}>{copiado ? 'Copiado!' : 'Copiar'}</button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {membros && !jogadores.length && <p className={styles.vazio}>Nenhum jogador entrou ainda. Passe o código para o grupo.</p>}
      {jogadores.length > 0 && (
        <ul className={styles.membros}>
          {jogadores.map((m) => (
            <li key={m.id}>
              <span className={styles.membroFoto}>
                {m.foto ? <img src={m.foto} alt="" referrerPolicy="no-referrer" /> : m.nome.charAt(0)}
              </span>
              <b>{m.nome}</b>
              <button type="button" onClick={() => tirar(m)} aria-label={`Tirar ${m.nome} da campanha`} title="Tirar da campanha">✕</button>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}

/* ---------------------------------------------------------------- */
/* Avisos (só o mestre escreve): a mesa lê no menu, em Novidades    */
/* ---------------------------------------------------------------- */
function Avisos({ campanha }) {
  const [avisos, setAvisos] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const efeito = { ativo: true };
    api.listarAvisos(campanha.id).then((a) => efeito.ativo && setAvisos(a)).catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id]);

  async function publicar(e) {
    e.preventDefault();
    if (!texto.trim()) return;
    try {
      setEnviando(true);
      setErro('');
      const novo = await api.criarAviso(campanha.id, texto);
      setAvisos((lista) => [novo, ...(lista ?? [])]);
      setTexto('');
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando(false);
    }
  }

  async function apagar(a) {
    if (!(await confirmar({ titulo: 'Apagar o aviso?', texto: a.texto, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirAviso(a.id);
      setAvisos((lista) => lista.filter((x) => x.id !== a.id));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Bloco titulo="Avisos para a mesa">
      <form className={styles.novoAviso} onSubmit={publicar}>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={2}
          maxLength={300}
          aria-label="Novo aviso"
          placeholder="Ex.: a sessão começa meia hora mais tarde."
        />
        <button type="submit" disabled={enviando || !texto.trim()}>Publicar</button>
      </form>
      <p className={styles.aviso}>Aparece em Novidades, para quem é da mesa, por 30 dias.</p>
      {erro && <p className="erro">{erro}</p>}
      {avisos?.length > 0 && (
        <ul className={styles.recados}>
          {avisos.map((a) => (
            <li key={a.id}>
              <p>{a.texto}</p>
              <button type="button" onClick={() => apagar(a)} aria-label="Apagar aviso" title="Apagar">✕</button>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}

function Bloco({ titulo, contagem, acao, children }) {
  return (
    <section className={styles.bloco}>
      <header className={styles.topoBloco}>
        <h2>{titulo}</h2>
        {contagem > 0 && <span className={styles.contagem}>{contagem}</span>}
        {acao}
      </header>
      {children}
    </section>
  );
}
