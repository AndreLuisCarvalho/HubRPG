import { useState } from 'react';
import { reduzirDocumento } from '../../services/imagem';
import Modal from '../Modal/Modal';
import AjustarFoto from './AjustarFoto';
import FotoComClipe from './FotoComClipe';
import { useVitrine } from './vitrine';
import styles from './EscolherFoto.module.scss';

/**
 * Retrato redondo do personagem. Sem foto mostra a inicial do nome.
 * - Sem foto: clicar abre o seletor de arquivo (no celular: câmera ou galeria) e depois o ajuste.
 * - Com foto: clicar amplia; dali dá para ajustar o enquadramento, trocar a foto e,
 *   para o mestre numa ficha salva (fichaId), mostrar a foto na tela de todos.
 * O recorte final (quadrado, leve) vai para onEscolher(dataUrl).
 */
export default function EscolherFoto({ imagem, inicial = '?', onEscolher, tamanho = 72, className = '', fichaId, nome }) {
  const [erro, setErro] = useState('');
  const [ajustando, setAjustando] = useState(null);   // a imagem no ajuste (data URL ou link)
  const [ampliada, setAmpliada] = useState(false);
  const vitrine = useVitrine();

  async function escolher(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';   // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    try {
      setErro('');
      // Grande o bastante para aproximar no ajuste; o recorte final é pequeno
      setAjustando(await reduzirDocumento(arquivo, 1400));
      setAmpliada(false);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const seletor = (rotulo) => (
    <input type="file" accept="image/*" onChange={escolher} aria-label={rotulo} />
  );

  const selo = (
    <span className={styles.selo} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
    </span>
  );

  return (
    <>
      {imagem ? (
        <button
          type="button"
          className={`${styles.foto} ${className}`}
          style={{ '--tamanho': `${tamanho}px` }}
          onClick={() => setAmpliada(true)}
          title={erro || 'Ampliar foto'}
          aria-label="Ampliar foto"
        >
          <img src={imagem} alt="" />
          {selo}
        </button>
      ) : (
        <label
          className={`${styles.foto} ${className}`}
          style={{ '--tamanho': `${tamanho}px` }}
          title={erro || 'Adicionar foto'}
        >
          <span className={styles.inicial}>{inicial}</span>
          {selo}
          {seletor('Adicionar foto')}
        </label>
      )}

      {ampliada && imagem && (
        <Modal aberto onFechar={() => setAmpliada(false)} largura="520px" classeCaixa={styles.caixaAmpliada}>
          <div className={styles.ampliada}>
            <FotoComClipe imagem={imagem} nome={nome} className={styles.fotoAmpliada} />
            <div className={styles.acoes}>
              {onEscolher && (
                <>
                  <button type="button" onClick={() => { setAjustando(imagem); setAmpliada(false); }}>Ajustar</button>
                  <label className={styles.trocar}>Trocar foto{seletor('Trocar foto')}</label>
                </>
              )}
              {vitrine?.mestre && fichaId && (
                <button
                  type="button"
                  className={styles.mostrar}
                  onClick={() => { vitrine.mostrar({ id: fichaId, nome, imagem }); setAmpliada(false); }}
                >
                  Mostrar para todos
                </button>
              )}
            </div>
            {erro && <p className="erro">{erro}</p>}
          </div>
        </Modal>
      )}

      {ajustando && (
        <AjustarFoto
          fonte={ajustando}
          onFechar={() => setAjustando(null)}
          onSalvar={(recorte) => { setAjustando(null); onEscolher?.(recorte); }}
        />
      )}
    </>
  );
}
