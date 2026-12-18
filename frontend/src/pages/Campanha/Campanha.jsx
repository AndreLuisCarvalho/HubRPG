import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../services/api';
import MenuCampanha from './MenuCampanha/MenuCampanha';
import VisaoGeral from './secoes/VisaoGeral/VisaoGeral';
import ListaFichas from './secoes/ListaFichas/ListaFichas';
import EmBreve from './secoes/EmBreve/EmBreve';
import ConvocacaoDeCombate from './ConvocacaoDeCombate';
import SessaoComecou from './SessaoComecou';
import styles from './Campanha.module.scss';
import DetalheFicha from './secoes/DetalheFicha/DetalheFicha';
import { FundoOutroLado } from '../../components';
import RolagemProvider, { baixarDeFundo } from '../../components/Dados/RolagemProvider';
import { obterSistema } from '../../sistemas';
import { definirPapel } from './visao';
import { anotarRegrasMedo } from '../../sistemas/ordemParanormal/medo';
import AvisosTempoReal from './AvisosTempoReal';
import ConviteDeAgente from './ConviteDeAgente';
import SomParaTodos from './SomParaTodos';
import MusicaAmbiente from './MusicaAmbiente';
import ImagemParaTodos from './ImagemParaTodos';
import PenalidadesDePuzzle from './PenalidadesDePuzzle';
import LimiteDeErro from '../../components/LimiteDeErro/LimiteDeErro';

// Leitor do livro: só baixa ao abrir a seção
const Livro = lazy(() => import('./secoes/Livro/Livro'));
const Sessoes = lazy(() => import('./secoes/Sessoes/Sessoes'));
const Dados = lazy(() => import('./secoes/Dados/Dados'));   // traz o three.js junto (prévia 3D)
const Itens = lazy(() => import('./secoes/Itens/Itens'));
const Arquivos = lazy(() => import('./secoes/Arquivos/Arquivos'));
const Mapas = lazy(() => import('./secoes/Mapas/Mapas'));
const carregarCombate = () => import('./secoes/Combate/Combate');
const Combate = lazy(carregarCombate);
const Roteiro = lazy(() => import('./secoes/Roteiro/Roteiro'));   // só o mestre
const Investigacao = lazy(() => import('./secoes/Investigacao/Investigacao'));
const Perfis = lazy(() => import('./secoes/Perfis/Perfis'));
const Puzzles = lazy(() => import('./secoes/Puzzles/Puzzles'));

export default function Campanha() {
  const { endereco } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [campanha, setCampanha] = useState(null);
  const [erro, setErro] = useState('');
  // Regras de medo (Sobrevivendo ao Horror): as regras do sistema leem daqui (cartões, combate)
  anotarRegrasMedo(campanha?.regras_medo);

  useEffect(() => {
    // Pelo endereço da URL (só o exato abre). O papel (mestre/jogador) fica anotado antes das
    // seções abrirem: elas leem a visão por ele
    setCampanha(null);
    setErro('');
    api.campanhaPorEndereco(endereco).then((c) => {
      definirPapel(c.id, c.papel);
      setCampanha(c);
    }).catch((e) => setErro(e.message));
  }, [endereco]);

  // A tela de Combate (a mais pesada) desce de fundo numa campanha do Ordem: abrir na hora da luta
  // fica instantâneo. Os dados 3D descem pelo RolagemProvider
  const temCombate = campanha?.sistema_id === 'ordem-paranormal';
  useEffect(() => (temCombate ? baixarDeFundo(carregarCombate) : undefined), [temCombate]);

  useEffect(() => {
    function aoTeclar(e) {
      const digitando = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable;
      // O Esc é do modal ou do menu aberto (ex.: a grade do NEX), não da campanha
      const modalAberto = document.querySelector('dialog[open], [role="dialog"]:not(dialog)');
      // Esc = Início da campanha (Visão geral); trocar de campanha é pelo nome dela no menu
      if (e.key === 'Escape' && !digitando && !modalAberto && !e.defaultPrevented) navigate(`/campanha/${endereco}`);
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [navigate, endereco]);

  if (erro) {
    return (
      <main className={styles.estado}>
        <p className="erro">{erro}</p>
        <Link to="/">← Voltar ao menu</Link>
      </main>
    );
  }

  if (!campanha) return <main className={styles.estado}><p>Carregando…</p></main>;
  const mestre = campanha.papel === 'mestre';

  return (
    // A paleta do sistema (se houver) vale por cima da cor da campanha
    <div className={styles.layout} style={{ '--cor': campanha.cor, ...obterSistema(campanha.sistema_id)?.paleta }}>
      <FundoOutroLado />
        <MenuCampanha campanha={campanha} />

        {/* Foto de ficha que o mestre mostra para todos (o botão fica na foto ampliada) */}
        <ImagemParaTodos campanha={campanha}>
        {/* Mesa de dados: dentro da paleta, para os dados terem as cores do sistema */}
        <RolagemProvider>
        {/* Jogadores: o mestre começou um combate → alerta em qualquer aba */}
        {!mestre && temCombate && <ConvocacaoDeCombate campanha={campanha} endereco={endereco} naArena={pathname.endsWith('/combate')} />}
        {/* Jogadores: o mestre iniciou uma sessão → faixa no topo */}
        {!mestre && <SessaoComecou campanha={campanha} endereco={endereco} />}
        <main className={styles.conteudo}>
          {/* Uma seção quebrada não derruba o menu; trocar de página tenta de novo */}
          <LimiteDeErro reiniciarEm={pathname}>
          <Routes>
            <Route index element={<VisaoGeral campanha={campanha} onAtualizar={setCampanha} />} />
            <Route path="sessoes" element={<Suspense fallback={null}><Sessoes campanha={campanha} /></Suspense>} />
            <Route path="jogadores" element={<ListaFichas key="jogador" campanha={campanha} tipo="jogador" titulo="Jogadores" />} />
            {/* NPCs e monstros são do mestre: o jogador volta para a visão geral */}
            <Route path="npcs" element={mestre ? <ListaFichas key="npc" campanha={campanha} tipo="npc" titulo="NPCs" /> : <Navigate to=".." replace />} />
            <Route path="monstros" element={mestre ? <ListaFichas key="monstro" campanha={campanha} tipo="monstro" titulo="Monstros" /> : <Navigate to=".." replace />} />
            <Route path="fichas/:fichaId" element={<DetalheFicha campanha={campanha} />} />
            <Route path="livro" element={<Suspense fallback={null}><Livro campanha={campanha} /></Suspense>} />
            <Route path="dados" element={<Suspense fallback={null}><Dados campanha={campanha} /></Suspense>} />
            <Route path="itens" element={<Suspense fallback={null}><Itens campanha={campanha} /></Suspense>} />
            <Route path="arquivos" element={<Suspense fallback={null}><Arquivos campanha={campanha} /></Suspense>} />
            <Route path="mapas" element={<Suspense fallback={null}><Mapas campanha={campanha} /></Suspense>} />
            <Route path="combate" element={<Suspense fallback={null}><Combate campanha={campanha} /></Suspense>} />
            <Route path="investigacao" element={<Suspense fallback={null}><Investigacao campanha={campanha} onAtualizar={setCampanha} /></Suspense>} />
            <Route path="perfis" element={<Suspense fallback={null}><Perfis campanha={campanha} /></Suspense>} />
            <Route path="puzzles" element={<Suspense fallback={null}><Puzzles campanha={campanha} /></Suspense>} />
            <Route path="roteiro"element={mestre ? <Suspense fallback={null}><Roteiro campanha={campanha} /></Suspense> : <Navigate to=".." replace />} />
            <Route path=":secao" element={<EmBreve />} />
          </Routes>
          </LimiteDeErro>
        </main>
        </RolagemProvider>
        </ImagemParaTodos>
        <LimiteDeErro silencioso reiniciarEm={pathname}><AvisosTempoReal campanha={campanha} onAtualizar={setCampanha} /></LimiteDeErro>
        <LimiteDeErro silencioso reiniciarEm={pathname}><ConviteDeAgente campanha={campanha} /></LimiteDeErro>
        <LimiteDeErro silencioso reiniciarEm={pathname}><SomParaTodos campanha={campanha} /></LimiteDeErro>
        <LimiteDeErro silencioso reiniciarEm={pathname}><MusicaAmbiente campanha={campanha} /></LimiteDeErro>
        <LimiteDeErro silencioso reiniciarEm={pathname}><PenalidadesDePuzzle campanha={campanha} /></LimiteDeErro>
      </div>
  );
}