import { Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../services/api';
import { useConta } from '../../conta/conta';
import { obterSistema } from '../../sistemas';
import RolagemProvider from '../../components/Dados/RolagemProvider';
import LimiteDeErro from '../../components/LimiteDeErro/LimiteDeErro';
import styles from './Personagem.module.scss';

/** A ficha de um personagem guardado na conta, fora de campanha: a mesma ficha de agente */
export default function Personagem() {
  const { id } = useParams();
  const { usuario } = useConta();
  const [personagem, setPersonagem] = useState(null);
  const [erro, setErro] = useState('');
  const sistema = obterSistema('ordem-paranormal');

  useEffect(() => {
    api.buscarPersonagem(id).then(setPersonagem).catch((e) => setErro(e.message));
  }, [id]);

  // A tela muda na hora e o servidor salva em seguida
  function salvar(alteracoes) {
    api.atualizarPersonagem(id, alteracoes).then(() => setErro(''))
      .catch((e) => setErro(`Não foi possível salvar: ${e.message}`));
  }
  function alterarDados(parcial) {
    setPersonagem((atual) => ({ ...atual, dados: { ...atual.dados, ...parcial } }));
    salvar({ dados: parcial });
  }
  function alterarFicha(parcial) {
    setPersonagem((atual) => ({ ...atual, ...parcial }));
    salvar(parcial);
  }

  return (
    <div className={styles.pagina} style={sistema.paleta}>
      <RolagemProvider>
        <main className={styles.conteudo}>
          <Link to="/" className={styles.voltar}>← Menu</Link>
          {erro && <p className="erro">{erro}</p>}
          {!personagem && !erro && <p>Carregando…</p>}
          {personagem && (
            <LimiteDeErro reiniciarEm={id}>
              <Suspense fallback={<p>Carregando ficha…</p>}>
                <sistema.Ficha
                  ficha={{ ...personagem, id: `p${personagem.id}`, tipo: 'jogador', dono_id: usuario.id }}
                  onAlterarDados={alterarDados}
                  onAlterarFicha={alterarFicha}
                  mestre={false}
                  regrasMedo={false}
                />
              </Suspense>
            </LimiteDeErro>
          )}
        </main>
      </RolagemProvider>
    </div>
  );
}
