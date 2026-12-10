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
export const IconePessoa = (p) => <Base {...p}><circle cx="12" cy="8.5" r="3.2" /><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" /></Base>;
