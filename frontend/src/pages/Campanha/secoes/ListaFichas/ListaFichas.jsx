import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../../services/api';
import { useConta } from '../../../../conta/conta';
import { useAoMudar } from '../../../../services/tempoReal';
import { obterSistema } from '../../../../sistemas';
import CardFicha from './CardFicha/CardFicha';
import NovaFicha from './NovaFicha/NovaFicha';
import Parentes from './Parentes/Parentes';
import Envios from '../../Envios/Envios';
import { confirmar } from '../../../../components/Confirmar/Confirmar';
import styles from './ListaFichas.module.scss';

const TIPOS = [
  { tipo: 'jogador', rotulo: 'Jogadores' },
  { tipo: 'npc', rotulo: 'NPCs' },
  { tipo: 'monstro', rotulo: 'Monstros' },
];

export default function ListaFichas({ campanha, tipo, titulo }) {
  const [fichas, setFichas] = useState(null);
  const [erro, setErro] = useState('');
  const [criando, setCriando] = useState(false);
  const navigate = useNavigate();
  const { usuario } = useConta();
  const sistema = obterSistema(campanha.sistema_id);

  // useCallback: a função só muda se a campanha ou o tipo mudarem
  const carregar = useCallback(
    () => api.listarFichas(campanha.id, tipo).then(setFichas).catch((e) => setErro(e.message)),
    [campanha.id, tipo]
  );

  useEffect(() => { carregar(); }, [carregar]);

  // Parentes dos agentes (o servidor só manda os que a conta pode ver)
  const [parentes, setParentes] = useState([]);
  const carregarParentes = useCallback(
    () => api.listarParentes(campanha.id).then(setParentes).catch((e) => setErro(e.message)),
    [campanha.id],
  );
  useEffect(() => { if (tipo === 'jogador') carregarParentes(); }, [tipo, carregarParentes]);

  // Tempo real: outra tela mudou uma ficha ou um parente
  useAoMudar(campanha.id, ['fichas', 'parentes'], (eventos) => {
    const tudo = eventos.some((e) => e.tabela === '*');
    if (tudo || eventos.some((e) => e.tabela === 'fichas')) carregar();
    if (tipo === 'jogador' && (tudo || eventos.some((e) => e.tabela === 'parentes'))) carregarParentes();
  });

  async function salvarParente(agente, parente, { nome, dados }) {
    if (parente) await api.atualizarParente(parente.id, { nome, dados });
    else await api.criarParente(campanha.id, { ficha_id: agente.id, nome, dados });
    await carregarParentes();
  }

  async function excluirParente(parente) {
    await api.excluirParente(parente.id);
    await carregarParentes();
  }

  const abrir = (ficha) => navigate(`/campanha/${campanha.endereco}/fichas/${ficha.id}`);

  async function criar({ nome, imagem, opcoes }) {
    try {
      const nova = await api.criarFicha(campanha.id, {
        nome,
        tipo,
        imagem,
        dados: sistema?.fichaInicial(opcoes) ?? {},
      });
      abrir(nova);
    } catch (e) {
      setErro(e.message);
    }
  }

  // Ações do menu ⋯: depois de cada uma, recarrega a lista
  async function executar(acao) {
    try {
      await acao();
      await carregar();
    } catch (e) {
      setErro(e.message);
    }
  }

  const duplicar = (f) => executar(() =>
    api.criarFicha(campanha.id, { nome: `${f.nome} (cópia)`, tipo: f.tipo, imagem: f.imagem, dados: f.dados })
  );
  const mover = (f, novoTipo) => executar(() => api.atualizarFicha(f.id, { tipo: novoTipo }));
  const excluir = (f) => executar(() => api.excluirFicha(f.id));

  const destinos = TIPOS.filter((t) => t.tipo !== tipo);

  // Jogador: cria só o próprio agente (um), vê o dele primeiro e os dos outros só no básico
  const jogador = campanha.papel === 'jogador';
  const meu = (f) => f.dono_id === usuario.id;
  const temAgente = (fichas ?? []).some(meu);
  const podeCriar = !jogador || (tipo === 'jogador' && fichas && !temAgente);
  const rotuloNovo = jogador ? 'Criar meu agente' : 'Nova ficha';
  // Na tela Jogadores, o jogador vê o dele em destaque e os outros como equipe
  const emEquipe = jogador && tipo === 'jogador';
  const equipe = (fichas ?? []).filter((f) => !meu(f));

  async function apagarMeu(f) {
    const sim = await confirmar({
      titulo: `Apagar ${f.nome}?`,
      texto: 'A ficha, o inventário e os parentes somem de vez.',
      confirmar: 'Apagar',
      perigo: true,
    });
    if (sim) excluir(f);
  }

  const cartaoDe = (f) => (
    <CardFicha
      key={f.id}
      ficha={f}
      sistema={sistema}
      destinos={destinos}
      comMenu={!jogador || meu(f)}
      doDono={emEquipe && meu(f)}
      selo={meu(f) ? 'Seu agente' : null}
      onAbrir={() => abrir(f)}
      onDuplicar={() => duplicar(f)}
      onMover={(novoTipo) => mover(f, novoTipo)}
      onExcluir={() => (emEquipe ? apagarMeu(f) : excluir(f))}
    />
  );

  // Agentes: o mestre e o dono veem os parentes embaixo do cartão
  const comParentes = (f) => {
    if (tipo !== 'jogador' || (jogador && !meu(f))) return cartaoDe(f);
    return (
      <div key={f.id} className={styles.agente}>
        {cartaoDe(f)}
        <Parentes
          agente={f}
          parentes={parentes.filter((p) => p.ficha_id === f.id)}
          mestre={!jogador}
          onSalvar={(parente, dados) => salvarParente(f, parente, dados)}
          onExcluir={excluirParente}
        />
      </div>
    );
  };

  const cartaoNovo = podeCriar && (
    <button className={styles.cardNovo} onClick={() => setCriando(true)}>
      <span aria-hidden="true">+</span>
      {rotuloNovo}
    </button>
  );

  return (
    <section className={styles.lista}>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>{titulo}</h1>
        {fichas && !emEquipe && <span className={styles.contador}>{fichas.length}</span>}
        {podeCriar && <button className={styles.novo} onClick={() => setCriando(true)}>+ {rotuloNovo}</button>}
      </header>

      {erro && <p className="erro">{erro}</p>}
      {tipo === 'jogador' && <Envios key={String(temAgente)} campanha={campanha} onMudou={carregar} />}
      {!fichas && !erro && <p className={styles.aviso}>Carregando…</p>}
      {jogador && fichas && !temAgente && (
        <p className={styles.aviso}>Crie o seu agente para entrar na mesa. Você tem direito a um.</p>
      )}

      {fichas && emEquipe && (
        <div className={styles.mesa}>
          {fichas.filter(meu).map(comParentes)}
          {cartaoNovo}
          {equipe.length > 0 && (
            <>
              <h2 className={styles.subtitulo}>Equipe <span className={styles.contador}>{equipe.length}</span></h2>
              <div className={styles.equipe}>{equipe.map(cartaoDe)}</div>
            </>
          )}
        </div>
      )}

      {fichas && !emEquipe && (
        <div className={styles.grade}>
          {fichas.map(comParentes)}
          {cartaoNovo}
        </div>
      )}

      {/* Montado só quando aberto: cada vez que abre, o formulário começa limpo */}
      {criando && (
        <NovaFicha
          aberto
          tipo={tipo}
          sistema={sistema}
          jogadorInicial={jogador ? usuario.nome : ''}
          onFechar={() => setCriando(false)}
          onCriar={criar}
        />
      )}
    </section>
  );
}