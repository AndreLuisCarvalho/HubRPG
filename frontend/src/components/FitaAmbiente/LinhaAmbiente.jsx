import { useState } from 'react';
import { api } from '../../services/api';
import { useConta } from '../../conta/conta';
import { nomeDoYoutube } from '../../musica/youtube';
import { alternarAmbiente, mudarAmbiente, useAmbiente, volumeDoAmbiente } from '../../musica/ambiente';
import styles from './FitaAmbiente.module.scss';

/** A fita da música ambiente do site, dentro da aba Música: tocar/parar, volume e (só o dono) trocar */
export default function LinhaAmbiente() {
  const { usuario } = useConta();
  const { fita, tocando, radio, volume, erro } = useAmbiente();
  const [editando, setEditando] = useState(false);
  const [link, setLink] = useState('');
  const [nome, setNome] = useState('');
  const [falha, setFalha] = useState('');

  const dono = Boolean(usuario?.dono);
  if (!fita?.uri && !dono) return null;

  async function gravar(e) {
    e.preventDefault();
    setFalha('');
    try {
      const titulo = nome.trim() || (link.trim() ? await nomeDoYoutube(link.trim()) : '') || '';
      mudarAmbiente({ fita: await api.salvarAmbiente({ link: link.trim(), nome: titulo }), erro: '' });
      setEditando(false);
      setLink('');
      setNome('');
    } catch (err) {
      setFalha(err.message);
    }
  }

  return (
    <div className={styles.linha} data-fita data-tocando={tocando ? true : undefined} aria-label="Música ambiente do site" role="group">
      {fita?.uri ? (
        <>
          <span className={styles.cassete} aria-hidden="true"><i className={styles.rolo} /><i className={styles.rolo} /></span>
          <span className={styles.nome} title={fita.nome}>
            <small>Música ambiente{radio ? ' · rádio por cima' : ''}</small>
            {fita.nome}
          </span>
          <button
            type="button"
            className={styles.botao}
            onClick={alternarAmbiente}
            aria-pressed={tocando}
            aria-label={tocando ? 'Parar a música ambiente' : 'Tocar a música ambiente'}
            title={tocando ? 'Parar a música ambiente neste aparelho' : 'Tocar a música ambiente'}
          >
            {tocando
              ? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M8 4v16" /><path d="M16 4v16" /></svg>
              : <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z" /></svg>}
          </button>
          <input
            type="range"
            className={styles.volume}
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(e) => volumeDoAmbiente(Number(e.target.value))}
            aria-label="Volume da música ambiente (só neste aparelho)"
            title="Volume neste aparelho"
          />
        </>
      ) : (
        <span className={styles.nome}><small>Música ambiente</small>Nenhuma fita escolhida</span>
      )}
      {dono && (
        <button type="button" className={styles.botao} onClick={() => setEditando((v) => !v)} aria-expanded={editando} title="Escolher a música ambiente do site">
          {fita?.uri ? 'Trocar' : 'Escolher'}
        </button>
      )}
      {dono && editando && (
        <form className={styles.form} onSubmit={gravar}>
          <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link do YouTube (vazio tira a fita)" inputMode="url" />
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da fita (opcional)" maxLength={60} />
          <div className={styles.acoes}>
            <button type="submit">Gravar</button>
            <button type="button" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </form>
      )}
      {(falha || erro) && <small className={styles.erro} role="alert">{falha || erro}</small>}
    </div>
  );
}
