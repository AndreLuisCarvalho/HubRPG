/*
 * Os ícones de "Meus dados", desenhados em traço fino (a giz), na cor do texto (currentColor):
 *  - IconeVirtual: um dado em perspectiva, com os pontos — o app rola;
 *  - IconeFisico: uma mão aberta soltando um dado — rolo na mesa de verdade.
 */
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
};

export function IconeVirtual({ className, tamanho = 18 }) {
  return (
    <svg {...base} width={tamanho} height={tamanho} className={className}>
      {/* O cubo: tampa e as duas faces */}
      <path d="M12 2.8 20.2 7.2 12 11.6 3.8 7.2Z" />
      <path d="M3.8 7.2v9.4L12 21.2v-9.6" />
      <path d="M20.2 7.2v9.4L12 21.2" />
      {/* Pontos: um na tampa, dois numa face, três na outra */}
      <circle cx="12" cy="7.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="6.6" cy="11.4" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="9.3" cy="16.4" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="14.6" cy="12.4" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="16.1" cy="14.6" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="17.6" cy="16.8" r="0.85" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconeFisico({ className, tamanho = 18 }) {
  return (
    <svg {...base} width={tamanho} height={tamanho} className={className}>
      {/* A mão aberta: quatro dedos separados, o polegar de lado e a palma */}
      <path d="M6.4 10.6V5.6a1.1 1.1 0 0 1 2.2 0v4.6" />
      <path d="M8.6 9.6V3.8a1.1 1.1 0 0 1 2.2 0v5.8" />
      <path d="M10.8 9.6V4.6a1.1 1.1 0 0 1 2.2 0v5.2" />
      <path d="M13 10.2V6.6a1.1 1.1 0 0 1 2.2 0v5.4c0 2.7-1.9 4.6-4.5 4.6h-1c-1.6 0-2.7-.7-3.6-1.9L3.6 11.3a1.15 1.15 0 0 1 1.8-1.4l1 1.1" />
      {/* O dado caindo, girado */}
      <path d="m16.4 15.6 4.1 1.1-1.1 4.1-4.1-1.1Z" />
      <circle cx="17.4" cy="18.2" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}
