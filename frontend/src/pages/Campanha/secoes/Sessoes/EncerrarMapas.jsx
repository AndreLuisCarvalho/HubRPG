import { useState } from 'react';
import { api } from '../../../../services/api';
import { gerarRelatorioDoMapa } from '../Mapas/relatorioMapa';
import styles from './MapasDaSessao.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

// O que fazer com cada mapa ao encerrar
const ESCOLHAS = [
  { id: 'manter', rotulo: 'Manter', dica: 'Guarda o relatório e o mapa continua para as próximas sessões.' },
  { id: 'arquivar', rotulo: 'Arquivar', dica: 'Guarda o relatório (com a miniatura) e tira o mapa da lista: libera o espaço da imagem.' },
  { id: 'excluir', rotulo: 'Excluir', dica: 'Apaga o mapa de vez, sem relatório.' },
];

/** Os ids dos mapas ligados a uma sessão (no banco é um texto JSON) */
export function mapasDaSessao(sessao) {
  try {
    const lista = JSON.parse(sessao?.mapas || '[]');
    return Array.isArray(lista) ? lista.map(Number).filter(Boolean) : [];
  } catch {
    return [];
  }
}

/**
 * Encerrar os mapas de uma sessão: para cada mapa ligado, Manter / Arquivar / Excluir.
 * Manter e arquivar geram o relatório (miniatura + o que havia no mapa) na sessão.
 * mapas: a lista leve dos mapas da campanha · agentes: { fichaId: nome }
 */
export default function EncerrarMapas({ campanhaId, sessao, mapas, agentes, onFeito, onCancelar }) {
  const ligados = mapasDaSessao(sessao).map((id) => mapas.find((m) => m.id === id)).filter(Boolean);
  const [escolha, setEscolha] = useState(() => Object.fromEntries(ligados.map((m) => [m.id, 'arquivar'])));
  const [andamento, setAndamento] = useState(null);   // texto do que está sendo feito
  const [erro, setErro] = useState('');

  async function encerrar() {
    const excluindo = ligados.filter((m) => escolha[m.id] === 'excluir');
    if (excluindo.length && !(await confirmar({ titulo: 'Excluir de vez?', texto: `${excluindo.map((m) => `“${m.nome}”`).join(', ')} serão apagados sem relatório. Não dá para desfazer.`, confirmar: 'Excluir', perigo: true }))) return;
    setErro('');
    const restantes = [];
    try {
      for (const m of ligados) {
        const acao = escolha[m.id];
        if (acao !== 'excluir') {
          setAndamento(`Gerando o relatório de “${m.nome}”…`);
          const relatorio = await gerarRelatorioDoMapa(m.id, agentes);
          await api.criarRelatorioMapa(campanhaId, { sessaoId: sessao.id, ...relatorio });
        }
        if (acao === 'manter') {
          restantes.push(m.id);
        } else {
          setAndamento(`${acao === 'arquivar' ? 'Arquivando' : 'Excluindo'} “${m.nome}”…`);
          await api.excluirMapa(m.id);
        }
      }
      // A sessão continua ligada só aos mapas mantidos
      const salva = await api.atualizarSessao(sessao.id, { mapas: JSON.stringify(restantes) });
      onFeito?.(salva);
    } catch (e) {
      setErro(`Parou no meio: ${e.message}. O que já foi feito ficou salvo.`);
    } finally {
      setAndamento(null);
    }
  }

  if (!ligados.length) {
    return (
      <div className={styles.encerrar}>
        <p className={styles.vazio}>Nenhum mapa ligado a esta sessão. Ligue os mapas no cartão da sessão.</p>
        <div className={styles.botoes}><button type="button" onClick={onCancelar}>Fechar</button></div>
      </div>
    );
  }

  return (
    <div className={styles.encerrar}>
      <p className={styles.ajuda}>
        Para cada mapa: <b>Manter</b> guarda o relatório e o mapa continua; <b>Arquivar</b> guarda o relatório e tira o mapa
        (libera o espaço); <b>Excluir</b> apaga sem relatório. Os jogadores veem o relatório sem o que estava oculto.
      </p>
      <ul className={styles.listaEncerrar}>
        {ligados.map((m) => (
          <li key={m.id}>
            <b>{m.nome}</b>
            <div className={styles.escolhas} role="radiogroup" aria-label={`O que fazer com ${m.nome}`}>
              {ESCOLHAS.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  role="radio"
                  aria-checked={escolha[m.id] === e.id}
                  data-perigo={e.id === 'excluir' || undefined}
                  onClick={() => setEscolha((x) => ({ ...x, [m.id]: e.id }))}
                  title={e.dica}
                  disabled={Boolean(andamento)}
                >
                  {e.rotulo}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {andamento && <p className={styles.andamento} aria-live="polite">{andamento}</p>}
      {erro && <p className="erro">{erro}</p>}
      <div className={styles.botoes}>
        <button type="button" onClick={onCancelar} disabled={Boolean(andamento)}>Cancelar</button>
        <button type="button" className={styles.primario} onClick={encerrar} disabled={Boolean(andamento)}>
          {andamento ? 'Encerrando…' : 'Encerrar mapas'}
        </button>
      </div>
    </div>
  );
}
