import styles from './CamadaLuz.module.scss';

/*
 * Luz dinâmica: o mapa escurece e só o que está perto de uma luz (tocha, lanterna, agente com luz)
 * aparece. Os jogadores veem quase tudo preto fora da luz; o mestre vê o mapa inteiro, só mais apagado.
 * "fontes": [{ id, x, y, r, cor, tremer }] já em pixels da tela. O buraco na escuridão é uma máscara
 * (cada luz é um círculo vazado; vários círculos juntos formam uma só área iluminada).
 */
const LIMITE = 24;

export default function CamadaLuz({ fontes, mestre }) {
  const lista = fontes.slice(0, LIMITE);
  const mascara = lista
    .map((f) => `radial-gradient(circle ${f.r}px at ${f.x}px ${f.y}px, transparent 0, transparent ${f.r * 0.55}px, #000 ${f.r}px)`)
    .join(',');
  return (
    <div className={styles.camada} aria-hidden="true">
      <div
        className={styles.escuro}
        data-mestre={mestre || undefined}
        style={lista.length ? { maskImage: mascara, WebkitMaskImage: mascara, maskComposite: 'intersect', WebkitMaskComposite: 'source-in' } : undefined}
      />
      {lista.map((f) => (
        <div
          key={f.id}
          className={styles.brilho}
          data-tremer={f.tremer || undefined}
          style={{ background: `radial-gradient(circle ${f.r}px at ${f.x}px ${f.y}px, ${f.cor}38 0, ${f.cor}00 ${f.r}px)` }}
        />
      ))}
    </div>
  );
}
