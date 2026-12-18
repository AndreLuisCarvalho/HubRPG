import { useState } from 'react';
import { reduzirDocumento } from '../../../../services/imagem';
import styles from './Mapas.module.scss';

const LIMITE_IMAGEM = 3.5 * 1024 * 1024;   // a requisição aceita 4 MB

/**
 * Imagem do pino (a vista do lugar, em primeira pessoa). Só o mestre vê, até mostrar para todos.
 * imagem: a atual (undefined = carregando, '' = sem imagem) · onMudar(dataURL | '')
 */
export default function CampoImagemPino({ imagem, onMudar, onErro }) {
  const [lendo, setLendo] = useState(false);

  async function escolher(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      onErro('');
      setLendo(true);
      let reduzida = await reduzirDocumento(arquivo, 2000, 0.82);
      if (reduzida.length > LIMITE_IMAGEM) reduzida = await reduzirDocumento(arquivo, 1500, 0.75);
      if (reduzida.length > LIMITE_IMAGEM) throw new Error('Imagem pesada demais, mesmo reduzida.');
      onMudar(reduzida);
    } catch (falha) {
      onErro(falha.message);
    } finally {
      setLendo(false);
    }
  }

  return (
    <div className={styles.campo}>
      <span>Imagem do lugar</span>
      <div className={styles.imagemMapa}>
        {imagem === undefined
          ? <span className={styles.papelVazio}>Carregando…</span>
          : imagem
            ? <img src={imagem} alt="" />
            : <span className={styles.papelVazio}>Sem imagem</span>}
        <div className={styles.botoesImagem}>
          <label className={styles.secundario}>
            {lendo ? 'Lendo…' : imagem ? 'Trocar imagem' : 'Escolher imagem'}
            <input type="file" accept="image/*" onChange={escolher} hidden disabled={lendo || imagem === undefined} />
          </label>
          {imagem && <button type="button" className={styles.secundario} onClick={() => onMudar('')}>Tirar imagem</button>}
        </div>
      </div>
      <small className={styles.ajuda}>Só você vê. Para os jogadores, abra o pino e use “Mostrar imagem para todos”.</small>
    </div>
  );
}
