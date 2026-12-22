import { lazy, Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Controle from './controle/Controle';
import { Confirmacoes } from './components/Confirmar/Confirmar';
import LimiteDeErro from './components/LimiteDeErro/LimiteDeErro';
import FitaAmbiente from './components/FitaAmbiente/FitaAmbiente';

// Cada página vira um arquivo separado: o menu inicial não baixa a campanha/ficha, e vice-versa
const MenuCampanhas = lazy(() => import('./pages/MenuCampanhas/MenuCampanhas'));
const Campanha = lazy(() => import('./pages/Campanha/Campanha'));
const Personagem = lazy(() => import('./pages/Personagem/Personagem'));

export default function App() {
  const { pathname } = useLocation();
  return (
    <Suspense fallback={null}>
      {/* Controle de videogame (ex.: Switch com Android): só liga quando um controle aparece */}
      <LimiteDeErro silencioso><Controle /></LimiteDeErro>
      {/* Confirmações e avisos no padrão do site (no lugar do confirm/alert do navegador) */}
      <LimiteDeErro silencioso><Confirmacoes /></LimiteDeErro>
      {/* Música ambiente do site: fita fixa na lateral, desde a escolha da campanha */}
      <LimiteDeErro silencioso><FitaAmbiente /></LimiteDeErro>
      {/* Última rede: sem isto, um erro fora das seções deixava a tela preta */}
      <LimiteDeErro reiniciarEm={pathname}>
      <Routes>
        <Route path="/" element={<MenuCampanhas />} />
        {/* /campanha/<md5>: o endereço fixo da campanha (o número não abre mais) */}
        <Route path="/campanha/:endereco/*" element={<Campanha />} />
        <Route path="/personagem/:id" element={<Personagem />} />
      </Routes>
      </LimiteDeErro>
    </Suspense>
  );
}
