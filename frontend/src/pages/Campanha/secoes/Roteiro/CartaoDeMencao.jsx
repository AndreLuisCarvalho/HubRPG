import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../../services/api';
import { rotuloDoTipo } from './mencoes';
import styles from './CartaoDeMencao.module.scss';

const ROTULO_DA_FICHA = { npc: 'NPC', monstro: 'Monstro', jogador: 'Jogador' };

/** O que mostrar de cada tipo de coisa mencionada: { nome, rotulo, imagem, texto, link } */
function resumoDe(tipo, id, apoio, endereco) {
  const base = `/campanha/${endereco}`;
  if (tipo === 'ficha') {
    const f = apoio.fichas.find((x) => x.id === id);
    if (!f) return null;
    const d = f.dados ?? {};
    return { nome: f.nome, rotulo: ROTULO_DA_FICHA[f.tipo] ?? 'Ficha', imagem: f.imagem, texto: d.descricao || d.aparencia || d.historia || '', link: `${base}/fichas/${id}` };
  }
  if (tipo === 'item') {
    const i = apoio.itens.find((x) => x.id === id);
    return i && { nome: i.nome, rotulo: 'Item', imagem: i.dados?.imagem, texto: i.dados?.descricao ?? '', link: `${base}/itens?abrir=${id}` };
  }
  if (tipo === 'puzzle') {
    const p = apoio.puzzles.find((x) => x.id === id);
    return p && { nome: p.nome ?? p.titulo, rotulo: 'Puzzle', imagem: p.dados?.imagem, texto: p.dados?.descricao || p.dados?.enunciado || '', link: `${base}/puzzles?abrir=${id}` };
  }
  const m = apoio.mapas.find((x) => x.id === id);
  return m && { nome: m.nome, rotulo: rotuloDoTipo('mapa'), imagem: '', texto: m.dados?.descricao ?? '', link: `${base}/mapas?mapa=${id}` };
}

/**
 * Balão que abre ao clicar numa etiqueta do texto da missão: imagem, nome e uma descrição curta.
 * `ancora` é o retângulo da etiqueta na tela; fecha com Esc, clique fora ou rolagem.
 */
export default function CartaoDeMencao({ tipo, id, apoio, endereco, ancora, onFechar }) {
  const resumo = resumoDe(tipo, id, apoio, endereco);
  const [imagemDoMapa, setImagemDoMapa] = useState('');
  const caixa = useRef(null);

  // A lista de mapas vem sem a imagem: busca só deste, ao abrir o balão
  useEffect(() => {
    if (tipo !== 'mapa') return undefined;
    let ativo = true;
    api.buscarMapa(id).then((m) => ativo && setImagemDoMapa(m.imagem || '')).catch(() => {});
    return () => { ativo = false; };
  }, [tipo, id]);

  useEffect(() => {
    const fora = (e) => { if (!caixa.current?.contains(e.target)) onFechar(); };
    const tecla = (e) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    window.addEventListener('resize', onFechar);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('resize', onFechar);
    };
  }, [onFechar]);

  if (!resumo) return null;
  const imagem = resumo.imagem || imagemDoMapa;

  // Abre embaixo da etiqueta; se faltar espaço, em cima
  const largura = Math.min(320, window.innerWidth - 16);
  const paraCima = window.innerHeight - ancora.bottom < 260 && ancora.top > window.innerHeight - ancora.bottom;
  const posicao = {
    left: Math.max(8, Math.min(ancora.left, window.innerWidth - largura - 8)),
    width: largura,
    ...(paraCima ? { bottom: window.innerHeight - ancora.top + 6 } : { top: ancora.bottom + 6 }),
    maxHeight: (paraCima ? ancora.top : window.innerHeight - ancora.bottom) - 18,
  };

  return (
    <div ref={caixa} className={styles.cartao} style={posicao} role="dialog" aria-label={`${resumo.rotulo}: ${resumo.nome}`}>
      {imagem && <img className={styles.imagem} src={imagem} alt="" />}
      <div className={styles.corpo}>
        <small>{resumo.rotulo}</small>
        <strong>{resumo.nome}</strong>
        <p className={resumo.texto ? undefined : styles.vazio}>{resumo.texto || 'Sem descrição ainda.'}</p>
        <Link to={resumo.link} className={styles.abrir}>Abrir →</Link>
      </div>
    </div>
  );
}
