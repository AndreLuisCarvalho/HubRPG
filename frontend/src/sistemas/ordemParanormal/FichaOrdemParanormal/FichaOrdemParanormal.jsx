import { useState } from 'react';
import ComEstiloDeDado from '../../../components/Dados/ComEstiloDeDado';
import Agente from './partes/Agente/Agente';
import Vitais from './partes/Vitais/Vitais';
import Pericias from './partes/Pericias/Pericias';
import Abas from './partes/Abas/Abas';
import FichaNpc from './FichaNpc/FichaNpc';
import FiltroTraco from './partes/FiltroTraco/FiltroTraco';
import { ehMonstro, ehNpcSimples } from '../regras';
import FichaMonstro from './FichaMonstro/FichaMonstro';
import styles from './FichaOrdemParanormal.module.scss';

// No celular, só uma dessas aparece por vez (as orbes ficam sempre no topo)
const VISTAS = [
  { id: 'agente', rotulo: 'Agente', icone: '✦' },
  { id: 'pericias', rotulo: 'Perícias', icone: '⬡' },
  { id: 'combate', rotulo: 'Combate', icone: '⚔' },
];

// Cada ficha rola com o próprio dado (cor ou skin escolhida na página Dados)
export default function FichaOrdemParanormal(props) {
  return (
    <ComEstiloDeDado estilo={props.ficha.dados?.dado}>
      <Ficha {...props} />
    </ComEstiloDeDado>
  );
}

function Ficha({ ficha, onAlterarDados, onAlterarFicha, mestre = false, regrasMedo = false }) {
  const [vista, setVista] = useState('agente');
  const { dados } = ficha;
  const visivel = (id) => (vista === id ? styles.visivel : '');

  // NPC simples (gente comum): ficha curta, sem classe, NEX ou atributos
  // Monstro (ameaça): ficha no formato do bloco do livro
  if (ehMonstro(dados)) {
    return <FichaMonstro ficha={ficha} onAlterarDados={onAlterarDados} onAlterarFicha={onAlterarFicha} />;
  }
  if (ehNpcSimples(dados)) {
    return <FichaNpc ficha={ficha} onAlterarDados={onAlterarDados} onAlterarFicha={onAlterarFicha} />;
  }

  return (
    <div className={styles.ficha}>
      <FiltroTraco />

      <Agente ficha={ficha} mestre={mestre} onAlterarDados={onAlterarDados} onAlterarFicha={onAlterarFicha} className={`${styles.agente} ${visivel('agente')}`} />
      <Vitais dados={dados} onAlterarDados={onAlterarDados} regrasMedo={regrasMedo} className={styles.vitais} />
      <Pericias dados={dados} onAlterarDados={onAlterarDados} className={`${styles.pericias} ${visivel('pericias')}`} />
      <Abas dados={dados} onAlterarDados={onAlterarDados} mestre={mestre} className={`${styles.abas} ${visivel('combate')}`} />

      <nav className={styles.navegacao} aria-label="Partes da ficha">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            aria-pressed={vista === v.id}
            className={vista === v.id ? styles.ativa : ''}
            onClick={() => setVista(v.id)}
          >
            <span aria-hidden="true">{v.icone}</span>
            {v.rotulo}
          </button>
        ))}
      </nav>
    </div>
  );
}