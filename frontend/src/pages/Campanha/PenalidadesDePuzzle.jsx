import { useCallback, useEffect, useRef } from 'react';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import { obterSistema } from '../../sistemas';
import { avisar } from '../../components/Confirmar/Confirmar';
import { comOItem } from '../../sistemas/ordemParanormal/itensCampanha';

// A tela de Puzzles avisa por aqui depois de uma tentativa (o tempo real não avisa a própria aba)
export const EVENTO_TENTOU = 'hubrpg:puzzle-tentou';

const NOMES = { san: 'SAN', pv: 'PV' };

/**
 * Lado negativo dos puzzles: o servidor só decide quem sofre e quanto; quem desconta na ficha é a
 * tela do dono do agente (o máximo de PV/SAN sai das regras do sistema, aqui no site).
 * Roda ao abrir a campanha, a cada aviso de puzzle e depois de cada tentativa desta aba:
 * pede as penalidades pendentes dos agentes da conta, "reserva" cada uma (vale uma vez só) e desconta.
 */
export default function PenalidadesDePuzzle({ campanha }) {
  const rodando = useRef(false);
  const deNovo = useRef(false);
  const sistema = obterSistema(campanha.sistema_id);
  const jogador = campanha.papel === 'jogador';

  const aplicar = useCallback(async () => {
    if (!jogador || !sistema?.perderRecurso) return;
    if (rodando.current) { deNovo.current = true; return; }
    rodando.current = true;
    try {
      const pendentes = await api.penalidadesDePuzzle(campanha.id);
      const sofridas = [];
      for (const p of pendentes) {
        const { aplicar: vale } = await api.aplicarPenalidade(p.puzzleId, p.penalidadeId, p.fichaId);
        if (!vale || !p.recurso || !p.quantidade) continue;
        const ficha = await api.buscarFicha(p.fichaId);
        await api.atualizarFicha(ficha.id, { dados: sistema.perderRecurso(ficha.dados, p.recurso, p.quantidade) });
        sofridas.push(p);
      }
      // Quem errou já vê o texto na tela do puzzle; o aviso é para o grupo todo (e para quem estava em outra aba)
      if (sofridas.length) {
        const p = sofridas[0];
        const total = sofridas.reduce((soma, s) => soma + (s.recurso === p.recurso ? s.quantidade : 0), 0);
        await avisar({
          titulo: p.puzzle || 'Puzzle',
          texto: `${p.texto ? `${p.texto}\n\n` : ''}Seu agente perdeu ${total} ${NOMES[p.recurso] ?? p.recurso}.`,
        });
      }

      // Itens ganhos ao resolver: a cópia na ficha é montada aqui (regras do sistema), o servidor marca o dono
      const recebidos = [];
      for (const en of await api.entregasDePuzzle(campanha.id)) {
        const ficha = await api.buscarFicha(en.fichaId);
        const { mudancas, dono } = comOItem(ficha.dados, en.item, ficha);
        const { aplicar: vale } = await api.aplicarEntrega(en.puzzleId, en.entregaId, ficha.id, dono);
        if (!vale) continue;
        await api.atualizarFicha(ficha.id, { dados: mudancas });
        recebidos.push(`${ficha.nome} recebeu: ${en.item.nome}`);
      }
      if (recebidos.length) await avisar({ titulo: 'Recompensa do puzzle', texto: `${recebidos.join('\n')}\n\nEstá no inventário.` });
    } catch {
      // Sem conexão: fica pendente no servidor e tenta de novo no próximo aviso
    } finally {
      rodando.current = false;
      if (deNovo.current) { deNovo.current = false; aplicar(); }
    }
  }, [campanha.id, jogador, sistema]);

  useEffect(() => { aplicar(); }, [aplicar]);
  useEffect(() => {
    window.addEventListener(EVENTO_TENTOU, aplicar);
    return () => window.removeEventListener(EVENTO_TENTOU, aplicar);
  }, [aplicar]);
  useAoMudar(campanha.id, ['puzzles'], aplicar, { esperar: false });

  return null;
}
