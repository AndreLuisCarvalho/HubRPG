import styles from './FotoComClipe.module.scss';

/**
 * Foto grande numa moldura de papel, levemente torta, presa por um clipe no topo,
 * com o nome escrito na faixa de baixo (como o retrato 3x4 do combate, só que grande).
 */
export default function FotoComClipe({ imagem, nome, className = '', paisagem = false }) {
  return (
    <figure className={`${styles.foto} ${paisagem ? styles.paisagem : ''} ${className}`}>
      <span className={styles.clipe} aria-hidden="true" />
      <img src={imagem} alt={nome ? `Foto de ${nome}` : ''} draggable={false} />
      {nome && <figcaption>{nome}</figcaption>}
    </figure>
  );
}
