import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles/global.scss';
import App from './App';
import ContaProvider from './conta/ContaProvider';
import { registrarApp } from './pwa/pwa';

registrarApp();

/*
 * Site atualizado com a aba aberta (ou bem no meio do deploy): um pedaço do app (ex.: a página da
 * campanha) não carrega e a tela ficava preta. Quando isso acontece, recarrega a página com paciência:
 * na hora, depois de 2 s e depois de 5 s (o deploy termina de entrar no ar nesse meio-tempo).
 * Se ainda assim não der, em vez da tela preta aparece um aviso com o botão de recarregar.
 * A contagem zera quando a página fica de pé por 15 s (ou depois de 1 minuto).
 */
const CHAVE_RECARGA = 'hubrpg:recargasPorVersao';
const ESPERAS = [0, 2000, 5000];

function lerRecargas() {
  try {
    const r = JSON.parse(sessionStorage.getItem(CHAVE_RECARGA));
    return r && Date.now() - r.desde < 60000 ? r : { vezes: 0, desde: Date.now() };
  } catch {
    return { vezes: 0, desde: Date.now() };
  }
}

function avisoDeAtualizacao() {
  if (document.getElementById('aviso-atualizacao')) return;
  const aviso = document.createElement('div');
  aviso.id = 'aviso-atualizacao';
  aviso.setAttribute('role', 'alert');
  aviso.style.cssText = 'position:fixed;inset:auto 16px 16px;z-index:99999;margin:0 auto;max-width:420px;padding:14px 16px;'
    + 'border:1px solid rgba(217,211,196,.38);background:#15151d;color:#e8e6f0;font:14px/1.45 "IBM Plex Sans",sans-serif;'
    + 'box-shadow:0 10px 30px rgba(0,0,0,.6);display:flex;gap:12px;align-items:center';
  aviso.innerHTML = '<span style="flex:1">O site acabou de ser atualizado e esta página não carregou direito.</span>';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.textContent = 'Recarregar';
  botao.style.cssText = 'padding:8px 14px;border:1px solid #d9d3c4;background:none;color:#e8e6f0;cursor:pointer;'
    + 'font:700 13px "Barlow Condensed",sans-serif;letter-spacing:.12em;text-transform:uppercase';
  botao.onclick = () => { sessionStorage.removeItem(CHAVE_RECARGA); window.location.reload(); };
  aviso.appendChild(botao);
  document.body.appendChild(aviso);
}

let recarregando = false;   // vários pedaços falhando juntos (o CSS e o JS) contam uma vez só
window.addEventListener('vite:preloadError', (evento) => {
  if (recarregando) { evento.preventDefault(); return; }
  const r = lerRecargas();
  if (r.vezes >= ESPERAS.length) { avisoDeAtualizacao(); return; }
  evento.preventDefault();
  recarregando = true;
  sessionStorage.setItem(CHAVE_RECARGA, JSON.stringify({ vezes: r.vezes + 1, desde: r.desde }));
  setTimeout(() => window.location.reload(), ESPERAS[r.vezes]);
});

// Ficou de pé: a próxima atualização começa a contagem do zero
setTimeout(() => sessionStorage.removeItem(CHAVE_RECARGA), 15000);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ContaProvider>
        <App />
      </ContaProvider>
    </BrowserRouter>
  </StrictMode>
);
