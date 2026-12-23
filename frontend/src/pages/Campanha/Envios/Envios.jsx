import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { useAoMudar } from '../../../services/tempoReal';
import { obterSistema } from '../../../sistemas';
import { useConta } from '../../../conta/conta';
import styles from './Envios.module.scss';

/*
 * Personagem enviado para a campanha. O jogador sem agente escolhe um dos "Meus personagens";
 * o mestre aceita (vira o agente, numa cópia) ou recusa.
 */
// onMudou: a lista de agentes da tela recarrega junto (sem esperar o aviso em tempo real)
export default function Envios({ campanha, onMudou }) {
  const { usuario } = useConta();
  const [envios, setEnvios] = useState(null);
  const [meus, setMeus] = useState([]);          // personagens da conta (só o jogador sem agente)
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const mestre = campanha.papel === 'mestre';
  const vale = campanha.sistema_id === 'ordem-paranormal';
  const classes = obterSistema(campanha.sistema_id)?.classes;

  const carregar = useCallback(async () => {
    if (!vale) return;
    try {
      const pedidos = await api.envios(campanha.id);
      let disponiveis = [];
      if (!mestre) {
        const agentes = await api.listarFichas(campanha.id, 'jogador');
        if (!agentes.some((a) => a.dono_id === usuario.id)) disponiveis = (await api.meusPersonagens()).filter((p) => !p.campanha);
      }
      setEnvios(pedidos);
      setMeus(disponiveis);
    } catch (e) {
      setErro(e.message);
    }
  }, [campanha.id, mestre, vale, usuario.id]);

  useEffect(() => { carregar(); }, [carregar]);
  useAoMudar(campanha.id, ['fichas'], carregar);

  async function executar(acao) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
    } catch (e) {
      setErro(e.message);
    }
    await Promise.all([carregar(), onMudou?.()]);
    setOcupado(false);
  }

  if (!envios) return null;
  const pedido = mestre ? null : envios[0];
  if (mestre ? !envios.length : !pedido && !meus.length) return null;

  const resumo = (e) => [classes?.find((c) => c.id === e.classe)?.nome, e.nex != null && `NEX ${e.nex}%`].filter(Boolean).join(' · ');

  return (
    <div className={styles.envios}>
      {erro && <p className="erro">{erro}</p>}

      {mestre && envios.map((e) => (
        <div key={e.id} className={styles.linha}>
          {e.imagem ? <img src={e.imagem} alt="" /> : <span className={styles.letra}>{e.nome[0]}</span>}
          <p>
            <strong>{e.jogador}</strong> quer entrar com <strong>{e.nome}</strong>
            <small>{resumo(e)}</small>
          </p>
          <button className={styles.principal} disabled={ocupado}
            onClick={() => executar(() => api.aceitarEnvio(campanha.id, e.id))}>Aceitar</button>
          <button disabled={ocupado} onClick={() => executar(() => api.recusarEnvio(campanha.id, e.id))}>Recusar</button>
        </div>
      ))}

      {pedido && (
        <div className={styles.linha}>
          <p>
            {pedido.recusado
              ? <>O mestre recusou <strong>{pedido.nome}</strong>.</>
              : <><strong>{pedido.nome}</strong> foi enviado. Esperando o mestre.</>}
          </p>
          <button disabled={ocupado} onClick={() => executar(() => api.cancelarEnvio(campanha.id, pedido.id))}>
            {pedido.recusado ? 'Entendi' : 'Cancelar envio'}
          </button>
        </div>
      )}

      {!mestre && meus.length > 0 && (!pedido || pedido.recusado) && (
        <div className={styles.linha}>
          <p>Enviar um dos meus personagens ao mestre:</p>
          {meus.map((p) => (
            <button key={p.id} disabled={ocupado}
              onClick={() => executar(() => api.enviarPersonagem(campanha.id, p.id))}>{p.nome}</button>
          ))}
        </div>
      )}
    </div>
  );
}
