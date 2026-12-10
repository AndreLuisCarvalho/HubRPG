import { useState } from 'react';
import { reduzirDocumento } from '../../../../services/imagem';
import styles from './Mapas.module.scss';

const LIMITE_IMAGEM = 3.5 * 1024 * 1024;   // a requisição aceita 4 MB

/**
 * Imagem em primeira pessoa (POV) do local, ao lado da planta baixa.
 * imagem: a atual (undefined = carregando, '' = sem POV) · onMudar(dataURL | '')
 */
export default function CampoPov({ imagem, onMudar, onErro }) {
  const [lendo, setLendo] = useState(false);

  async function escolher(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      onErro('');
      setLendo(true);
      let reduzida = await reduzirDocumento(arquivo, 2400, 0.82);
      if (reduzida.length > LIMITE_IMAGEM) reduzida = await reduzirDocumento(arquivo, 1800, 0.75);
      if (reduzida.length > LIMITE_IMAGEM) throw new Error('Imagem POV pesada demais, mesmo reduzida.');
      onMudar(reduzida);
    } catch (falha) {
      onErro(falha.message);
    } finally {
      setLendo(false);
    }
  }

  return (
    <div className={styles.campo}>
      <span>Primeira pessoa (POV)</span>
      <div className={styles.imagemMapa}>
        {imagem === undefined
          ? <span className={styles.papelVazio}>Carregando…</span>
          : imagem
            ? <img src={imagem} alt="" />
            : <span className={styles.papelVazio}>Sem POV: só a planta baixa</span>}
        <div className={styles.botoesImagem}>
          <label className={styles.secundario}>
            {lendo ? 'Lendo…' : imagem ? 'Trocar POV' : 'Escolher POV'}
            <input type="file" accept="image/*" onChange={escolher} hidden disabled={lendo || imagem === undefined} />
          </label>
          {imagem && <button type="button" className={styles.secundario} onClick={() => onMudar('')}>Tirar POV</button>}
        </div>
      </div>
      <small className={styles.ajuda}>A vista de quem está no local. Na mesa, você troca entre Planta e Primeira pessoa, e a tela dos jogadores troca junto.</small>
    </div>
  );
}
