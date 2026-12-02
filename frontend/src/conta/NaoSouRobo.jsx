import { useEffect, useState } from 'react';
import { api } from '../services/api';
import styles from './Login.module.scss';

/**
 * "Não sou robô" simples: a caixinha; marcando, aparece uma conta fácil ("3 + 4") para responder.
 * O servidor confere a resposta (o site não sabe qual é). onMudar recebe { desafio, resposta } ou
 * null (desmarcado). "renovar" muda quando o servidor recusou: vem uma conta nova.
 */
export default function NaoSouRobo({ onMudar, renovar = 0 }) {
  const [marcado, setMarcado] = useState(false);
  const [pergunta, setPergunta] = useState(null);   // { pergunta, desafio }
  const [resposta, setResposta] = useState('');
  const [erro, setErro] = useState('');

  async function buscar() {
    setResposta('');
    setErro('');
    try {
      setPergunta(await api.desafio());
    } catch (e) {
      setErro(e.message);
    }
  }

  // O servidor recusou: pergunta nova
  useEffect(() => {
    if (renovar && marcado) buscar();
  }, [renovar]);

  useEffect(() => {
    onMudar(marcado && pergunta && resposta.trim() ? { desafio: pergunta.desafio, resposta: resposta.trim() } : null);
  }, [marcado, pergunta, resposta]);

  function marcar(e) {
    setMarcado(e.target.checked);
    if (e.target.checked && !pergunta) buscar();
  }

  return (
    <div className={styles.robo} data-marcado={marcado || undefined}>
      <label className={styles.caixaRobo}>
        <input type="checkbox" checked={marcado} onChange={marcar} />
        <span>Não sou robô</span>
      </label>
      {marcado && pergunta && (
        <label className={styles.conta}>
          <span>Quanto é {pergunta.pergunta}?</span>
          <input
            value={resposta}
            onChange={(e) => setResposta(e.target.value.replace(/\D/g, '').slice(0, 3))}
            inputMode="numeric"
            autoComplete="off"
            aria-label={`Quanto é ${pergunta.pergunta}`}
          />
          <button type="button" onClick={buscar} title="Outra conta" aria-label="Outra conta">↻</button>
        </label>
      )}
      {erro && <small className="erro">{erro}</small>}
    </div>
  );
}
