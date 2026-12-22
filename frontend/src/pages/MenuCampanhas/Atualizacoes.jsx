import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { confirmar } from '../../components/Confirmar/Confirmar';
import styles from './PainelContas.module.scss';

/* Aba "Atualizações" (só o dono do site): o que aparece em Novidades para todas as contas. */
export default function Atualizacoes() {
  const [lista, setLista] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const efeito = { ativo: true };
    api.listarAtualizacoes().then((l) => efeito.ativo && setLista(l)).catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, []);

  async function publicar(e) {
    e.preventDefault();
    if (!texto.trim()) return;
    try {
      setEnviando(true);
      setErro('');
      const nova = await api.publicarAtualizacao(texto);
      setLista((l) => [nova, ...(l ?? [])]);
      setTexto('');
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando(false);
    }
  }

  async function apagar(a) {
    if (!(await confirmar({ titulo: 'Apagar a atualização?', texto: a.texto, confirmar: 'Apagar', perigo: true }))) return;
    try {
      await api.excluirAtualizacao(a.id);
      setLista((l) => l.filter((x) => x.id !== a.id));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <>
      <form className={styles.novaAtualizacao} onSubmit={publicar}>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          maxLength={300}
          aria-label="Nova atualização"
          placeholder="Ex.: agora dá para enviar o personagem ao mestre."
        />
        <button type="submit" disabled={enviando || !texto.trim()}>Publicar</button>
      </form>
      <p className={styles.aviso}>Todas as contas veem em Novidades, por 30 dias.</p>
      {erro && <p className="erro">{erro}</p>}
      {lista?.length > 0 && (
        <ul className={styles.atualizacoes}>
          {lista.map((a) => (
            <li key={a.id}>
              <p>{a.texto}</p>
              <button type="button" onClick={() => apagar(a)} aria-label="Apagar atualização" title="Apagar">✕</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
