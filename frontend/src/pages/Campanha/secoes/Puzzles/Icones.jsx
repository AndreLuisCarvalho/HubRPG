// Ícones de linha da aba Puzzles (mesmo traço dos outros ícones do site)
const Base = ({ tamanho = 16, children }) => (
  <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const IconeCerto = (p) => <Base {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Base>;
export const IconeErrado = (p) => <Base {...p}><path d="M6 6l12 12M18 6L6 18" /></Base>;
export const IconeCadeado = (p) => <Base {...p}><rect x="5" y="11" width="14" height="9" rx="1.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Base>;
export const IconeAberto = (p) => <Base {...p}><rect x="5" y="11" width="14" height="9" rx="1.5" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></Base>;
export const IconeRaio = (p) => <Base {...p}><path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z" /></Base>;
export const IconeOlho = (p) => <Base {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></Base>;
export const IconeGrupo = (p) => <Base {...p}><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9.5" r="2.4" /><path d="M16 14.2a4.5 4.5 0 0 1 5 4.8" /></Base>;
export const IconeRelogio = (p) => <Base {...p}><circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.5 2M10 2.5h4M12 2.5v3" /></Base>;
export const IconeDica = (p) => <Base {...p}><path d="M9 17.5h6M10 20.5h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v1.5h5V16c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" /></Base>;
export const IconeDado = (p) => <Base {...p}><path d="M12 2.5l8.5 5v9L12 21.5l-8.5-5v-9L12 2.5z" /><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9.5" /></Base>;
export const IconePessoa =(p) => <Base {...p}><circle cx="12" cy="8.5" r="3.2" /><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" /></Base>;
