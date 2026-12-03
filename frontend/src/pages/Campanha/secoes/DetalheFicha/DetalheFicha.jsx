import { Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import { obterSistema } from '../../../../sistemas';
import styles from './DetalheFicha.module.scss';

const VOLTAR_PARA = {
  jogador: { caminho: 'jogadores', rotulo: 'Jogadores' },
  npc: { caminho: 'npcs', rotulo: 'NPCs' },
  monstro: { caminho: 'monstros', rotulo: 'Monstros' },
};

/** Mestre: qual jogador usa este agente (o jogador passa a ver e editar a ficha) */
function DonoDaFicha({ campanha, ficha, onMudar }) {
  const [membros, setMembros] = useState([]);
  useEffect(() => {
    api.listarMembros(campanha.id).then((m) => setMembros(m.filter((x) => x.papel === 'jogador'))).catch(() => {});
  }, [campanha.id]);

  return (
    <label className={styles.dono}>
      <span>Jogador deste agente</span>
      <select value={ficha.dono_id ?? ''} onChange={(e) => onMudar(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Ninguém (só o mestre)</option>
        {membros.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
      </select>
    </label>
  );
}

export default function DetalheFicha({ campanha }) {
  const { fichaId } = useParams();
  const [ficha, setFicha] = useState(null);
  const [erro, setErro] = useState('');
  const sistema = obterSistema(campanha.sistema_id);

  useEffect(() => {
    api.buscarFicha(fichaId).then(setFicha).catch((e) => setErro(e.message));
  }, [fichaId]);

  // Tempo real: esta ficha mudou em outra tela (o mestre deu dano, o jogador gastou PE…).
  // Se a pessoa estiver digitando aqui, espera ela sair do campo.
  useAoMudar(campanha.id, ['fichas'], (eventos) => {
    if (!eventos.some((e) => e.tabela === '*' || e.id === Number(fichaId))) return;
    if (eventos.some((e) => e.acao === 'apagou' && e.id === Number(fichaId))) return setErro('Esta ficha foi apagada.');
    api.buscarFicha(fichaId).then(setFicha).catch(() => {});
  });

  // Atualização otimista: a tela muda na hora e o servidor salva em seguida
  function alterarDados(parcial) {
    setFicha((atual) => ({ ...atual, dados: { ...atual.dados, ...parcial } }));
    api.atualizarFicha(fichaId, { dados: parcial })
      .catch((e) => setErro(`Não foi possível salvar: ${e.message}`));
  }

  // Campos da própria ficha, fora de "dados" (ex.: { imagem })
  function alterarFicha(parcial) {
    setFicha((atual) => ({ ...atual, ...parcial }));
    api.atualizarFicha(fichaId, parcial)
      .catch((e) => setErro(`Não foi possível salvar: ${e.message}`));
  }

  if (!ficha) {
    return <p className={erro ? 'erro' : styles.aviso}>{erro || 'Carregando…'}</p>;
  }

  const voltar = VOLTAR_PARA[ficha.tipo] ?? VOLTAR_PARA.jogador;
  const linkVoltar = (
    <Link to={`/campanha/${campanha.endereco}/${voltar.caminho}`} className={styles.voltar}>
      ← {voltar.rotulo}
    </Link>
  );

  // Agente de outro jogador: o servidor manda só o básico
  if (ficha.basica) {
    return (
      <section className={styles.detalhe}>
        {linkVoltar}
        <p className={styles.aviso}>A ficha de {ficha.nome} é do jogador dele: só ele e o mestre abrem.</p>
      </section>
    );
  }

  return (
    <section className={styles.detalhe}>
      {linkVoltar}

      {erro && <p className="erro">{erro}</p>}
      {campanha.papel === 'mestre' && ficha.tipo === 'jogador' && (
        <DonoDaFicha campanha={campanha} ficha={ficha} onMudar={(dono_id) => alterarFicha({ dono_id })} />
      )}

      {sistema ? (
        // A ficha do sistema é carregada sob demanda (arquivo separado)
        <Suspense fallback={<p className={styles.aviso}>Carregando ficha…</p>}>
          <sistema.Ficha ficha={ficha} onAlterarDados={alterarDados} onAlterarFicha={alterarFicha} mestre={campanha.papel === 'mestre'} />
        </Suspense>
      ) : (
        <p className={styles.aviso}>
          A ficha do sistema “{campanha.sistema_id || 'não definido'}” ainda não está disponível.
        </p>
      )}
    </section>
  );
}