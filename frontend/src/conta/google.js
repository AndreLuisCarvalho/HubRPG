const SCRIPT_GOOGLE = 'https://accounts.google.com/gsi/client';

// O script do Google (botão de entrar e acesso ao Drive), uma vez só
let carregandoGoogle = null;
export function carregarGoogle() {
  carregandoGoogle ??= new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = SCRIPT_GOOGLE;
    s.async = true;
    s.onload = ok;
    s.onerror = () => { carregandoGoogle = null; falha(new Error('Não foi possível carregar o login do Google')); };
    document.head.appendChild(s);
  });
  return carregandoGoogle;
}
