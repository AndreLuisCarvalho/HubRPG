// Ícones da barra do mapa (traço na cor do texto, 24×24)
const CAMINHOS = {
  desenhar: <><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z" /><path d="M14 7l3 3" /></>,
  pino: <><path d="M12 21s-6-5.6-6-10.5A6 6 0 0 1 18 10.5C18 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.2" /></>,
  rota: <><circle cx="5" cy="18" r="1.8" /><path d="M7 17c5-1 3-7 8-8" strokeDasharray="2.2 2.4" /><path d="M16 4l4 4m0-4l-4 4" /></>,
  postit: <><path d="M5 4h14v10l-5 6H5z" /><path d="M14 20v-6h5" /><path d="M8 8.5h8M8 11.5h5" /></>,
  comodo: <><path d="M4 4h16v16H4z" /><path d="M4 12h7m4 0h5M11 4v5m0 6v5" /></>,
  nevoa: <><path d="M7 16h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 8.2 4 4 0 0 0 7 16z" /><path d="M5 19.5h14" /></>,
  medir: <><path d="M3 15.5L15.5 3 21 8.5 8.5 21z" /><path d="M7 12l2 2m1-5l2 2m1-5l2 2" /></>,
  ferramentas: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
  luz: <path d="M12 3c3 3.5 5.5 5.7 5.5 9.2a5.5 5.5 0 0 1-11 0c0-2.2 1.1-3.5 2.6-5 .3 1.4 1 2.2 1.9 2.5C10.8 7.8 11 5.4 12 3z" />,
  mapa: <><circle cx="5.5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="18.5" cy="12" r="1.4" /></>,
  cadeado: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  cadeadoAberto: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.6-1.7" /></>,
  estrela: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  retangulo: <rect x="4" y="6" width="16" height="12" rx="1" />,
  livre: <path d="M5 18l3-11 6 3 5-5 1 13z" />,
  editar: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></>,
  olho: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  pincel: <><path d="M14.5 4.5l5 5-7.5 7.5-5-5z" /><path d="M7 12.5c-2 0-3.5 1.5-3.5 3.5 0 1.6-.5 2.6-1 3.5 3 0 7-1 7-5" /></>,
  circulo: <circle cx="12" cy="12" r="8" />,
  triangulo: <path d="M12 4.5l8.5 15h-17z" />,
  lupa: <><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></>,
  mais: <path d="M12 5v14M5 12h14" />,
  menos: <path d="M5 12h14" />,
  enquadrar: <><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>,
  telaCheia: <><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /><path d="M4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5" /></>,
  sairTelaCheia: <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />,
  arrastar: <><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></>,
  // Planta baixa e primeira pessoa (POV)
  planta: <><path d="M4 4h16v16H4z" /><path d="M4 11h6v9M14 4v7h6" /></>,
  pov: <><path d="M3 20l5-8 4 5 3-4 6 7" /><path d="M3 20h18" /><circle cx="16.5" cy="6.5" r="2" /></>,
};

export default function IconeMapa({ nome, cheio = false, tamanho = 22 }) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill={cheio ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {CAMINHOS[nome]}
    </svg>
  );
}
