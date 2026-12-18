import { useEffect, useState } from 'react';
import { api } from '../../../../services/api';
import styles from './EntregarAgente.module.scss';

/**
 * Só o mestre, num agente sem dono: convida um jogador da campanha (que ainda não tenha agente) para ficar
 * com ele. O jogador vê o convite e aceita ou recusa; aceito, a ficha passa a ser dele de vez.
 */
export default function EntregarAgente({ campanhaId, ficha, onMudou }) {
  const [candidatos, setCandidatos] = useState(null);   // jogadores sem agente
  const [escolhido, setEscolhido] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const convite = ficha.dados?.convite;

  useEffect(() => {
    let vivo = true;
    Promise.all([api.listarMembros(campanhaId), api.listarFichas(campanhaId, 'jogador')])
      .then(([membros, fichas]) => {
        if (!vivo) return;
        const comAgente = new Set(fichas.filter((f) => f.dono_id).map((f) => f.dono_id));
        setCandidatos(membros.filter((m) => m.papel === 'jogador' && !comAgente.has(m.id)));
      })
      .catch(() => vivo && setCandidatos([]));
    return () => { vivo = false; };
  }, [campanhaId, ficha.id, convite?.para]);

  async function agir(pedido) {
    setEnviando(true);
    setErro('');
    try {
      onMudou(await pedido());
      setEscolhido('');
    } catch (e) {
      setErro(e.message);
    }
    setEnviando(false);
  }

  if (convite) {
    return (
      <div className={styles.entrega}>
        <p><b>Convite enviado para {convite.nome}.</b> Quando ele aceitar, o agente passa a ser dele.</p>
        <button type="button" disabled={enviando} onClick={() => agir(() => api.cancelarConvite(ficha.id))}>Cancelar convite</button>
        {erro && <p className="erro">{erro}</p>}
      </div>
    );
  }

  return (
    <div className={styles.entrega}>
      <p><b>Este agente é seu.</b> Para passar a ficha a um jogador, convide-o: ele aceita e fica com o agente de vez.</p>
      {candidatos && !candidatos.length ? (
        <small>Nenhum jogador sem agente na campanha. O jogador precisa entrar com o código e ainda não ter um agente.</small>
      ) : (
        <div className={styles.linha}>
          <select value={escolhido} onChange={(e) => setEscolhido(e.target.value)} aria-label="Jogador que vai receber o agente" disabled={!candidatos}>
            <option value="">Escolha o jogador…</option>
            {(candidatos ?? []).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
          <button type="button" disabled={!escolhido || enviando} onClick={() => agir(() => api.convidarAgente(ficha.id, Number(escolhido)))}>
            Enviar convite
          </button>
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
