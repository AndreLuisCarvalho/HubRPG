import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { formatarData, lerData, quantoFalta } from '../Campanha/secoes/Sessoes/agenda';
import styles from './Novidades.module.scss';

// A próxima de cada campanha, a mais perto primeiro. Sessão de hoje vale o dia inteiro
function proximas(sessoes) {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const porCampanha = new Map();
  sessoes
    .filter((s) => lerData(s.data) >= hoje)
    .sort((a, b) => lerData(a.data) - lerData(b.data))
    .forEach((s) => { if (!porCampanha.has(s.campanha_id)) porCampanha.set(s.campanha_id, s); });
  return [...porCampanha.values()];
}

const LIBERADO = { mapa: 'Novo mapa', item: 'Novo item', arquivo: 'Novo arquivo', puzzle: 'Novo puzzle' };

// Avisos e coisas liberadas numa lista só, o mais novo primeiro
const recentes = ({ avisos = [], liberadas = [], atualizacoes = [] }) => [   // vazio: servidor ainda na versão anterior
  ...atualizacoes.map((a) => ({ ...a, chave: `site-${a.id}`, rotulo: 'Atualização do site', quando: a.criado_em })),
  ...avisos.map((a) => ({ ...a, chave: `aviso-${a.id}`, rotulo: 'Aviso', quando: a.criado_em })),
  ...liberadas.map((l, i) => ({ ...l, chave: `liberada-${i}`, rotulo: LIBERADO[l.tipo], texto: l.nome })),
].sort((a, b) => b.quando.localeCompare(a.quando));

// O banco grava em UTC, sem o "Z"
const diaDoAviso = (quando) => new Date(`${quando.replace(' ', 'T')}Z`)
  .toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

/* Painel à direita da página das campanhas (no celular, embaixo). Sem nada a contar, não aparece. */
export default function Novidades() {
  const [sessoes, setSessoes] = useState([]);
  const [noticias, setNoticias] = useState([]);

  useEffect(() => {
    api.novidades().then((n) => {
      setSessoes(proximas(n.sessoes));
      setNoticias(recentes(n));
    }).catch(() => {});   // o painel é um extra: sem erro na tela
  }, []);

  if (!sessoes.length && !noticias.length) return null;
  return (
    <aside className={styles.painel} aria-label="Novidades">
      <h2 className={styles.titulo}>Novidades</h2>
      {sessoes.map((s) => {
        const falta = quantoFalta(s.data);
        const perto = falta === 'hoje' || falta === 'amanhã';
        return (
          <article key={s.id} className={styles.item} style={{ '--cor': s.cor || '#8b5cf6' }}>
            <small>Próxima sessão · {s.campanha}</small>
            <strong>{formatarData(s.data)}</strong>
            {s.titulo && <span>{s.titulo}</span>}
            {perto && <em>{falta === 'hoje' ? 'Hoje' : 'Amanhã'}</em>}
          </article>
        );
      })}
      {noticias.map((n) => (
        <article key={n.chave} className={styles.item} style={{ '--cor': n.cor || '#8b5cf6' }}>
          <small>{[n.rotulo, n.campanha, diaDoAviso(n.quando)].filter(Boolean).join(' · ')}</small>
          <p>{n.texto}</p>
        </article>
      ))}
    </aside>
  );
}
