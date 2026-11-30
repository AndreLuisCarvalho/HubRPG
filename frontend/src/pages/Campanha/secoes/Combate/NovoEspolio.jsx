import { useEffect, useState } from 'react';
import Seletor from '../../../../components/Seletor/Seletor';
import { api } from '../../../../services/api';
import { ITEM_NOVO } from '../../../../sistemas/ordemParanormal/itensCampanha';
import { entregarItem } from '../Itens/entregar';
import styles from './Relatorio.module.scss';

const novoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Espólio (só o mestre, no relatório): escolhe um item do catálogo (ou cria um pelo nome) e o agente
 * que ficou com ele. O item vai para a ficha do agente (como na aba Itens) e entra no relatório, que
 * aparece também na sessão do combate.
 * agentes: [{ fichaId, nome }] (os agentes que lutaram)
 */
export default function NovoEspolio({ campanhaId, agentes, onEntregue }) {
  const [itens, setItens] = useState([]);
  const [itemId, setItemId] = useState('novo');
  const [nome, setNome] = useState('');
  const [fichaId, setFichaId] = useState(agentes[0]?.fichaId ?? null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api.listarItens(campanhaId).then(setItens).catch(() => {});
  }, [campanhaId]);

  if (!agentes.length) return null;

  const pronto = fichaId && (itemId === 'novo' ? nome.trim() : itemId);

  async function entregar(e) {
    e.preventDefault();
    if (!pronto) return;
    setEnviando(true);
    setErro('');
    try {
      const item = itemId === 'novo'
        ? await api.criarItem(campanhaId, { ...ITEM_NOVO, nome: nome.trim(), dados: { ...ITEM_NOVO.dados } })
        : itens.find((i) => i.id === itemId);
      const salvo = await entregarItem(item, fichaId);
      setItens((lista) => [salvo, ...lista.filter((i) => i.id !== salvo.id)]);
      onEntregue({ id: novoId(), itemId: salvo.id, nome: salvo.nome, fichaId, agente: agentes.find((a) => a.fichaId === fichaId)?.nome ?? '' });
      setNome('');
      setItemId('novo');
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className={styles.novoEspolio} onSubmit={entregar}>
      <div className={styles.campoEspolio}>
        <Seletor
          rotulo="Item"
          valor={itemId}
          opcoes={[
            { valor: 'novo', rotulo: '+ Item novo', detalhe: 'escrever o nome' },
            ...itens.map((i) => ({ valor: i.id, rotulo: i.nome, detalhe: i.dados.dono ? `com ${i.dados.dono.nome}` : 'no cofre' })),
          ]}
          onMudar={setItemId}
        />
      </div>
      {itemId === 'novo' && (
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do item" maxLength={80} aria-label="Nome do item novo" />
      )}
      <div className={styles.campoEspolio}>
        <Seletor
          rotulo="Agente que ficou com o item"
          valor={fichaId}
          opcoes={agentes.map((a) => ({ valor: a.fichaId, rotulo: a.nome }))}
          onMudar={setFichaId}
        />
      </div>
      <button type="submit" disabled={!pronto || enviando}>{enviando ? 'Entregando…' : 'Entregar'}</button>
      {erro && <p className="erro">{erro}</p>}
    </form>
  );
}
