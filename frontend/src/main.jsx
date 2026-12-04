import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles/global.scss';
import App from './App';
import ContaProvider from './conta/ContaProvider';

/*
 * Site atualizado com a aba aberta: os pedaços antigos do app (ex.: a ficha) já não existem no servidor
 * e a tela ficava preta ao abrir uma parte nova. Quando um pedaço não carrega, recarrega a página uma vez
 * (vem a versão nova). Se falhar de novo logo em seguida, não fica recarregando sem parar.
 */
window.addEventListener('vite:preloadError', (evento) => {
  const chave = 'hubrpg:recarregouPorVersao';
  const ultima = Number(sessionStorage.getItem(chave)) || 0;
  if (Date.now() - ultima < 10000) return;
  evento.preventDefault();
  sessionStorage.setItem(chave, String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ContaProvider>
        <App />
      </ContaProvider>
    </BrowserRouter>
  </StrictMode>
);
