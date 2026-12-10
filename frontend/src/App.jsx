import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Controle from './controle/Controle';
import { Confirmacoes } from './components/Confirmar/Confirmar';

// Cada página vira um arquivo separado: o menu inicial não baixa a campanha/ficha, e vice-versa
const MenuCampanhas = lazy(() => import('./pages/MenuCampanhas/MenuCampanhas'));
const Campanha = lazy(() => import('./pages/Campanha/Campanha'));

export default function App() {
  return (
    <Suspense fallback={null}>
      {/* Controle de videogame (ex.: Switch com Android): só liga quando um controle aparece */}
      <Controle />
      {/* Confirmações e avisos no padrão do site (no lugar do confirm/alert do navegador) */}
      <Confirmacoes />
      <Routes>
        <Route path="/" element={<MenuCampanhas />} />
        {/* /campanha/<md5>: o endereço fixo da campanha (o número não abre mais) */}
        <Route path="/campanha/:endereco/*" element={<Campanha />} />
      </Routes>
    </Suspense>
  );
}
