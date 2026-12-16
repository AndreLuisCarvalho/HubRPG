import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { voltandoDoSpotify, voltarDoSpotify } from './musica/spotify';
import Controle from './controle/Controle';
import { Confirmacoes } from './components/Confirmar/Confirmar';
import LimiteDeErro from './components/LimiteDeErro/LimiteDeErro';

// Cada página vira um arquivo separado: o menu inicial não baixa a campanha/ficha, e vice-versa
const MenuCampanhas = lazy(() => import('./pages/MenuCampanhas/MenuCampanhas'));
const Campanha = lazy(() => import('./pages/Campanha/Campanha'));

export default function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // Voltou do login do Spotify (?code=…): guarda o token e volta para a tela de onde saiu
  useEffect(() => {
    if (!voltandoDoSpotify()) return;
    voltarDoSpotify().catch(() => null).then((volta) => navigate(volta || '/', { replace: true }));
  }, [navigate]);
  return (
    <Suspense fallback={null}>
      {/* Controle de videogame (ex.: Switch com Android): só liga quando um controle aparece */}
      <LimiteDeErro silencioso><Controle /></LimiteDeErro>
      {/* Confirmações e avisos no padrão do site (no lugar do confirm/alert do navegador) */}
      <LimiteDeErro silencioso><Confirmacoes /></LimiteDeErro>
      {/* Última rede: sem isto, um erro fora das seções deixava a tela preta */}
      <LimiteDeErro reiniciarEm={pathname}>
      <Routes>
        <Route path="/" element={<MenuCampanhas />} />
        {/* /campanha/<md5>: o endereço fixo da campanha (o número não abre mais) */}
        <Route path="/campanha/:endereco/*" element={<Campanha />} />
      </Routes>
      </LimiteDeErro>
    </Suspense>
  );
}
