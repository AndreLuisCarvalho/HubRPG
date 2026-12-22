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

// O banco grava em UTC, sem o "Z"
const diaDoAviso = (quando) => new Date(`${quando.replace(' ', 'T')}Z`)
  .toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

/* Painel à direita da página das campanhas (no celular, embaixo). Sem nada a contar, não aparece. */
export default function Novidades() {
  const [sessoes, setSessoes] = useState([]);
  const [avisos, setAvisos] = useState([]);

  useEffect(() => {
    api.novidades().then((n) => {
      setSessoes(proximas(n.sessoes));
      setAvisos(n.avisos ?? []);   // servidor ainda na versão anterior
    }).catch(() => {});   // o painel é um extra: sem erro na tela
  }, []);

  if (!sessoes.length && !avisos.length) return null;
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
      {avisos.map((a) => (
        <article key={`aviso-${a.id}`} className={styles.item} style={{ '--cor': a.cor || '#8b5cf6' }}>
          <small>Aviso · {a.campanha} · {diaDoAviso(a.criado_em)}</small>
          <p>{a.texto}</p>
        </article>
      ))}
    </aside>
  );
}
