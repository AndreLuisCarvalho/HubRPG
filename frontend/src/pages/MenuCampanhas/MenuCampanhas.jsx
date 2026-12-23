import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { CardCampanha, InfoCampanha, PalcoMapa } from '../../components';
import Modal from '../../components/Modal/Modal';
import ExcluirCampanha from '../../components/ExcluirCampanha/ExcluirCampanha';
import MinhaConta from '../../conta/MinhaConta';
import { useConta } from '../../conta/conta';
import { FormEntrar, FormNovaCampanha } from './FormsCampanha';
import PainelContas from './PainelContas';
import CenaMesa from './CenaMesa';
import Novidades from './Novidades';
import MeusPersonagens from './MeusPersonagens';
import styles from './MenuCampanhas.module.scss';

const DURACAO_MERGULHO = 800; // ms, igual ao SCSS

export default function MenuCampanhas() {
  const [campanhas, setCampanhas] = useState([]);
  const [selecionada, setSelecionada] = useState(0);
  const [carregou, setCarregou] = useState(false);
  const [anterior, setAnterior] = useState(null);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState('');
  const [janela, setJanela] = useState(null);   // 'criar' | 'entrar' | 'personagem' | …
  const listaRef = useRef(null);
  const navigate = useNavigate();
  const { usuario, sair } = useConta();
  // Dono: quantas pessoas pediram senha nova (vem com a conta; diminui ao gerar a provisória)
  const [pedidosDeSenha, setPedidosDeSenha] = useState(usuario.pedidosDeSenha ?? 0);
  // Dono: o que pede atenção na Central (erros, backup atrasado, conta esperando)
  const [central, setCentral] = useState(null);
  const [abaDaJanela, setAbaDaJanela] = useState('contas');
  const atualizarCentral = useCallback(() => {
    if (usuario.dono) api.resumoCentral().then(setCentral).catch(() => {});
  }, [usuario.dono]);
  useEffect(() => { atualizarCentral(); }, [atualizarCentral]);

  // Campanha nova (criada ou entrou pelo código): entra direto nela
  function abrirNova(campanha) {
    setJanela(null);
    navigate(`/campanha/${campanha.endereco}`);
  }

  useEffect(() => {
    api.listarCampanhas().then((lista) => { setCampanhas(lista); setCarregou(true); }).catch((e) => setErro(e.message));
  }, []);

  function selecionar(indice) {
    if (indice === selecionada || entrando) return;
    setAnterior(selecionada);
    setSelecionada(indice);
  }

  function entrar(indice = selecionada) {
    const campanha = campanhas[indice];
    if (entrando || !campanha) return;
    setSelecionada(indice);
    setEntrando(true);
    setTimeout(() => navigate(`/campanha/${campanha.endereco}`), DURACAO_MERGULHO);
  }

  // Teclado: ↑ ↓ escolhem, Enter entra
  useEffect(() => {
    function aoTeclar(e) {
      if (!campanhas.length || janela) return;
      if (e.target.closest?.('[data-personagens]')) return;   // Enter ali abre o personagem
      // Janela aberta (ex.: confirmar apagar): as teclas são dela
      if (document.querySelector('dialog[open], [role="dialog"]:not(dialog)')) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const passo = e.key === 'ArrowDown' ? 1 : -1;
        selecionar(Math.min(Math.max(selecionada + passo, 0), campanhas.length - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        entrar();
      }
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [campanhas, selecionada, entrando, janela]);

  useEffect(() => {
    listaRef.current?.children[selecionada]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selecionada]);

  const atual = campanhas[selecionada];
  const semCampanha = carregou && campanhas.length === 0;

  return (
    <main className={`${styles.pagina} ${entrando ? styles.entrando : ''} ${semCampanha ? styles.semCampanha : ''}`}>
      <aside className={styles.lateral}>
        {/* A conta: foto e nome (abrem Minha conta) e sair */}
        <div className={styles.conta}>
          <button type="button" className={styles.minhaConta} onClick={() => setJanela('minha')} title="Minha conta">
            <span className={styles.avatar}>
              {usuario.foto ? <img src={usuario.foto} alt="" referrerPolicy="no-referrer" /> : usuario.nome.charAt(0)}
            </span>
            <span className={styles.contaNome}>
              <b>{usuario.nome}</b>
              {usuario.teste ? <small>conta de teste</small> : usuario.email && <small>{usuario.email}</small>}
            </span>
          </button>
          {usuario.dono && (
            <button type="button" className={styles.botaoContas} onClick={() => { setAbaDaJanela('contas'); setJanela('contas'); }}>
              Contas
              {/* Pedidos de senha nova, erros do site e backup atrasado */}
              {(central?.total ?? pedidosDeSenha) > 0 && <b className={styles.selo} title="Pede a sua atenção na Central">{central?.total ?? pedidosDeSenha}</b>}
            </button>
          )}
          <button type="button" onClick={sair}>Sair</button>
        </div>

        <header>
          <p className={styles.rotulo}>Menu principal</p>
          <h1 className={styles.titulo}>Campanhas de RPG</h1>
          <p className={styles.subtitulo}>{campanhas.length ? 'Selecione a campanha' : 'Crie uma campanha ou entre na de alguém com o código'}</p>
        </header>

        {/* Dono: avisa ao abrir o site quando a Central tem algo (erro, backup atrasado, conta esperando) */}
        {usuario.dono && central?.total > 0 && (
          <button type="button" className={styles.avisoCentral} onClick={() => { setAbaDaJanela('central'); setJanela('contas'); }}>
            <b>Central</b>
            {[
              central.erros > 0 && `${central.erros} erro${central.erros === 1 ? '' : 's'} no site`,
              central.backup.atrasado && 'backup atrasado',
              central.pendentes > 0 && `${central.pendentes} conta${central.pendentes === 1 ? '' : 's'} esperando aprovação`,
              central.codigosTravados > 0 && `${central.codigosTravados} código${central.codigosTravados === 1 ? '' : 's'} de acesso travado${central.codigosTravados === 1 ? '' : 's'}`,
            ].filter(Boolean).join(' · ')}
          </button>
        )}

        <div className={styles.acoes}>
          <button type="button" className={styles.principal} onClick={() => setJanela('criar')}>+ Criar campanha</button>
          <button type="button" onClick={() => setJanela('entrar')}>Entrar com código</button>
        </div>

        {erro && <p className="erro">Não foi possível carregar: {erro}</p>}

        <div className={styles.lista} ref={listaRef}>
          {campanhas.map((c, i) => (
            <CardCampanha
              key={c.id}
              campanha={c}
              selecionado={i === selecionada}
              onSelecionar={() => selecionar(i)}
              onEntrar={() => entrar(i)}
            />
          ))}
        </div>

        {/* Só o mestre da campanha selecionada pode excluí-la */}
        {atual?.papel === 'mestre' && (
          <button type="button" className={styles.excluir} onClick={() => setJanela('excluir')}>
            🗑 Excluir “{atual.nome}”
          </button>
        )}

        <MeusPersonagens criando={janela === 'personagem'} onCriando={(aberto) => setJanela(aberto ? 'personagem' : null)} />

        <p className={styles.dica}>
          <kbd>↑ ↓</kbd> escolher · <kbd>Enter</kbd> entrar
        </p>
      </aside>

      <PalcoMapa
        campanhas={campanhas}
        selecionada={selecionada}
        anterior={anterior}
        mergulhando={entrando}
      >
        {semCampanha && <CenaMesa />}
        {atual && <InfoCampanha key={atual.id} campanha={atual} />}
      </PalcoMapa>

      <Novidades key={String(janela === 'contas')} />   {/* relê ao fechar Contas */}

      <div className={styles.cortina} />

      <Modal aberto={janela === 'criar'} onFechar={() => setJanela(null)} titulo="Nova campanha" sobretitulo="Você será o mestre" largura="480px">
        {janela === 'criar' && <FormNovaCampanha onCriada={abrirNova} />}
      </Modal>
      <Modal aberto={janela === 'entrar'} onFechar={() => setJanela(null)} titulo="Entrar numa campanha" sobretitulo="Como jogador" largura="400px">
        {janela === 'entrar' && <FormEntrar onEntrou={abrirNova} />}
      </Modal>
      <Modal aberto={janela === 'minha'} onFechar={() => setJanela(null)} titulo="Minha conta" sobretitulo="Só você vê" largura="460px">
        {janela === 'minha' && <MinhaConta />}
      </Modal>
      <ExcluirCampanha
        campanha={atual}
        aberto={janela === 'excluir'}
        onFechar={() => setJanela(null)}
        onExcluida={(apagada) => {
          setJanela(null);
          setCampanhas((lista) => lista.filter((c) => c.id !== apagada.id));
          setAnterior(null);
          setSelecionada((i) => Math.max(0, Math.min(i, campanhas.length - 2)));
        }}
      />
      {usuario.dono && (
        <Modal aberto={janela === 'contas'} onFechar={() => setJanela(null)} titulo="Contas do site" sobretitulo="Só você vê" largura="680px">
          {janela === 'contas' && (
            <PainelContas
              meuId={usuario.id}
              abaInicial={abaDaJanela}
              onCentralMudou={atualizarCentral}
              onPedidoAtendido={() => { setPedidosDeSenha((n) => Math.max(0, n - 1)); atualizarCentral(); }}
              // Se a campanha apagada estava na lista do menu, sai dela também
              onCampanhaExcluida={(apagada) => {
                setCampanhas((lista) => lista.filter((c) => c.id !== apagada.id));
                setAnterior(null);
                setSelecionada(0);
              }}
            />
          )}
        </Modal>
      )}
    </main>
  );
}