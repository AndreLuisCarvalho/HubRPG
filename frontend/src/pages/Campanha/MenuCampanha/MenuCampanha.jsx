import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { IconeFisico, IconeVirtual } from '../../../components/Dados/IconesDosDados';
import { useModoDosDados } from '../../../components/Dados/modoDosDados';
import { spotifyLigado } from '../../../musica/spotify';
import { EVENTO_ESTADO, EVENTO_PAINEL } from '../MusicaAmbiente';
import styles from './MenuCampanha.module.scss';

// O mesmo critério do mixin "celular" do SCSS: lá o menu é a barra do topo e não recolhe
const CELULAR = '(max-width: 800px), (orientation: landscape) and (max-height: 540px) and (pointer: coarse)';
const CHAVE_RECOLHIDO = 'hubrpg:menuRecolhido';

function useCelular() {
  const [celular, setCelular] = useState(() => window.matchMedia(CELULAR).matches);
  useEffect(() => {
    const consulta = window.matchMedia(CELULAR);
    const mudar = () => setCelular(consulta.matches);
    consulta.addEventListener('change', mudar);
    return () => consulta.removeEventListener('change', mudar);
  }, []);
  return celular;
}

const GRUPOS = [
  {
    titulo: null,
    itens: [
      { caminho: '', rotulo: 'Visão geral', icone: '◈' },
      { caminho: 'sessoes', rotulo: 'Sessões', icone: '◷' },
      // Só o mestre: o que ele prepara antes de jogar
      { caminho: 'roteiro', rotulo: 'Roteiro', icone: '◫', soMestre: true },
      // Todos: o mural com as pistas que o mestre marcou como encontradas
      { caminho: 'investigacao', rotulo: 'Investigação', icone: '⌕' },
      // Todos: os enigmas que o mestre libera (o grupo resolve ao vivo)
      { caminho: 'puzzles', rotulo: 'Puzzles', icone: '⧉' },
    ],
  },
  {
    titulo: 'Fichas',
    itens: [
      { caminho: 'jogadores', rotulo: 'Jogadores', icone: '♟' },
      { caminho: 'npcs', rotulo: 'NPCs', icone: '☉', soMestre: true },
      { caminho: 'monstros', rotulo: 'Monstros', icone: '☠', soMestre: true },
    ],
  },
  {
    titulo: 'Mesa',
    itens: [
      { caminho: 'combate', rotulo: 'Combate', icone: '✸' },
      { caminho: 'mapas', rotulo: 'Mapas', icone: '▦' },
      { caminho: 'arquivos', rotulo: 'Arquivos', icone: '▤' },
      { caminho: 'itens', rotulo: 'Itens', icone: '⚔' },
      { caminho: 'livro', rotulo: 'Livro do sistema', icone: '❖' },
      { caminho: 'dados', rotulo: 'Dados', icone: '⚄' },
    ],
  },
];

export default function MenuCampanha({ campanha }) {
  const base = `/campanha/${campanha.endereco}`;
  const mestre = campanha.papel === 'mestre';
  // No celular a lista vira uma gaveta; no PC ela fica sempre à mostra
  const [aberto, setAberto] = useState(false);
  // PC e tablet: o menu pode recolher para uma faixa só com os ícones (lembrado neste aparelho)
  const celular = useCelular();
  const [recolhidoSalvo, setRecolhidoSalvo] = useState(() => localStorage.getItem(CHAVE_RECOLHIDO) === '1');
  const recolhido = recolhidoSalvo && !celular;
  // Como esta tela rola os dados (ficha e combate): no app ou na mesa de verdade
  const modoDosDados = useModoDosDados();
  const maoNaMesa = Boolean(modoDosDados.fisico);
  // Música: o item do menu abre o painel; o ponto aceso mostra que há música no ar neste aparelho
  const [musicaNoAr, setMusicaNoAr] = useState(false);
  useEffect(() => {
    const ouvir = (e) => setMusicaNoAr(Boolean(e.detail?.noAr));
    window.addEventListener(EVENTO_ESTADO, ouvir);
    return () => window.removeEventListener(EVENTO_ESTADO, ouvir);
  }, []);
  const temMusica = mestre || spotifyLigado;

  function alternarRecolhido() {
    const novo = !recolhidoSalvo;
    setRecolhidoSalvo(novo);
    if (novo) localStorage.setItem(CHAVE_RECOLHIDO, '1');
    else localStorage.removeItem(CHAVE_RECOLHIDO);
  }

  return (
    // data-recolhido: o layout da campanha estreita a coluna do menu (Campanha.module.scss)
    <nav className={`${styles.menu} ${aberto ? styles.aberto : ''} ${recolhido ? styles.recolhido : ''}`} data-recolhido={recolhido || undefined}>
      <div className={styles.topo}>
        <div className={styles.linhaTopo}>
          {/* Início da campanha (Visão geral); o Esc faz o mesmo */}
          <Link to={base} className={styles.voltar} title="Início da campanha: Visão geral (Esc)" onClick={() => setAberto(false)}>
            ←<span className={styles.textoVoltar}> Início <kbd>Esc</kbd></span>
          </Link>
          <button
            type="button"
            className={styles.recolher}
            onClick={alternarRecolhido}
            aria-pressed={recolhido}
            aria-label={recolhido ? 'Abrir o menu lateral' : 'Recolher o menu lateral'}
            title={recolhido ? 'Abrir o menu' : 'Recolher o menu'}
          >
            {recolhido ? '»' : '«'}
          </button>
        </div>

        {/* Tocar no nome da campanha: volta para a escolha de campanhas */}
        <Link to="/" className={styles.cabecalho} title="Trocar de campanha">
          <span className={styles.sistema}>{campanha.sistema || 'Sistema livre'}</span>
          <span className={styles.nome}>{campanha.nome}</span>
          <span className={styles.trocar}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h13l-3-3M20 16H7l3 3" />
            </svg>
            Trocar de campanha
          </span>
        </Link>

        <button
          type="button"
          className={styles.alternar}
          aria-expanded={aberto}
          aria-controls="itens-campanha"
          aria-label={aberto ? 'Fechar menu da campanha' : 'Abrir menu da campanha'}
          onClick={() => setAberto((a) => !a)}
        >
          {aberto ? '✕' : '☰'}
        </button>
      </div>

      <div id="itens-campanha" className={styles.itens}>
        {/* Meus dados: 🎲 o app rola / ✋ eu rolo na mesa e digito (recolhido: um botão que alterna) */}
        <div className={styles.dados}>
          {recolhido ? (
            <button
              type="button"
              className={styles.dadosRecolhido}
              onClick={() => modoDosDados.escolher(!maoNaMesa)}
              title={maoNaMesa ? 'Meus dados: físicos (toque para o app rolar)' : 'Meus dados: o app rola (toque para rolar na mesa)'}
              aria-label={maoNaMesa ? 'Meus dados: físicos. Trocar para virtual' : 'Meus dados: virtuais. Trocar para físico'}
            >
              {maoNaMesa ? <IconeFisico tamanho={20} /> : <IconeVirtual tamanho={20} />}
            </button>
          ) : (
            <>
              <span className={styles.rotuloGrupo}>Meus dados</span>
              <div className={styles.abas} role="tablist" aria-label="Meus dados" title="Como você rola: no app (Virtual) ou na mesa de verdade, tocando cada dado (Físico)">
                <button type="button" role="tab" aria-selected={!maoNaMesa} onClick={() => modoDosDados.escolher(false)}>
                  <IconeVirtual tamanho={16} /> Virtual
                </button>
                <button type="button" role="tab" aria-selected={maoNaMesa} onClick={() => modoDosDados.escolher(true)}>
                  <IconeFisico tamanho={16} /> Físico
                </button>
              </div>
            </>
          )}
        </div>

        {/* Grupo sem nenhum item para esta conta (ex.: "Mestre" para o jogador) não aparece */}
        {GRUPOS.filter((grupo) => grupo.itens.some((item) => mestre || !item.soMestre)).map((grupo, i) => (
          <div key={i} className={styles.grupo}>
            {grupo.titulo && <span className={styles.rotuloGrupo}>{grupo.titulo}</span>}

            {grupo.itens.filter((item) => mestre || !item.soMestre).map((item) => (
              <NavLink
                key={item.caminho}
                to={item.caminho ? `${base}/${item.caminho}` : base}
                end={!item.caminho}   // "Visão geral" só fica ativa na página exata
                onClick={() => setAberto(false)}   // escolheu uma seção: fecha a gaveta
                className={({ isActive }) => `${styles.item} ${isActive ? styles.ativo : ''}`}
                title={recolhido ? item.rotulo : undefined}   // recolhido: o nome aparece ao passar o mouse
                aria-label={recolhido ? item.rotulo : undefined}
              >
                <span className={styles.icone} aria-hidden="true">{item.icone}</span>
                <span className={styles.rotulo}>{item.rotulo}</span>
                {item.emBreve && <span className={styles.emBreve}>breve</span>}
              </NavLink>
            ))}

            {/* Música: no fim da Mesa; abre o painel (não é uma página) */}
            {grupo.titulo === 'Mesa' && temMusica && (
              <button
                type="button"
                className={styles.item}
                onClick={() => { window.dispatchEvent(new CustomEvent(EVENTO_PAINEL)); setAberto(false); }}
                title={recolhido ? 'Música' : undefined}
                aria-label={recolhido ? 'Música' : undefined}
              >
                <span className={styles.icone} aria-hidden="true">♪</span>
                <span className={styles.rotulo}>Música</span>
                {musicaNoAr && <span className={styles.noAr} aria-label="tocando" />}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Clicar fora da gaveta fecha */}
      {aberto && <div className={styles.veu} onClick={() => setAberto(false)} aria-hidden="true" />}
    </nav>
  );
}
