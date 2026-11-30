import { useEffect, useRef, useState } from 'react';
import Modal from '../Modal/Modal';
import { api } from '../../services/api';
import styles from './ExcluirCampanha.module.scss';

/**
 * Excluir a campanha (só o mestre: o servidor também confere). Apaga tudo, sem volta, então o botão
 * só libera depois de digitar o nome exato da campanha. Usado no menu inicial e no Editar da
 * Visão geral. onExcluida: depois que o servidor apagou.
 */
// excluir: quem apaga (padrão: a rota do mestre; o dono do site usa a dele, que vale para qualquer campanha)
export default function ExcluirCampanha({ campanha, aberto, onFechar, onExcluida, excluir: apagar = (id) => api.excluirCampanha(id) }) {
  const [digitado, setDigitado] = useState('');
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState('');

  const campo = useRef(null);

  // Toda vez que abre, começa vazio e com o cursor no campo (o <dialog> puxaria o foco para o ✕)
  useEffect(() => {
    if (!aberto) return undefined;
    setDigitado('');
    setErro('');
    setApagando(false);
    const t = setTimeout(() => campo.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [aberto]);

  if (!campanha) return null;
  const confere = digitado.trim() === campanha.nome.trim();

  async function excluir(e) {
    e.preventDefault();
    if (!confere) return;
    setApagando(true);
    setErro('');
    try {
      await apagar(campanha.id);
      onExcluida(campanha);
    } catch (falha) {
      setErro(falha.message);
      setApagando(false);
    }
  }

  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo="Excluir campanha" sobretitulo="Não dá para desfazer" largura="460px">
      {aberto && (
        <form className={styles.form} onSubmit={excluir}>
          <p>
            Isso apaga <b>{campanha.nome}</b> para sempre: fichas, sessões, combates, mapas, arquivos, itens,
            roteiro e as notas de todos. Os jogadores perdem o acesso na hora.
          </p>
          <label>
            <span>Para confirmar, digite o nome da campanha</span>
            <input
              value={digitado}
              onChange={(e) => setDigitado(e.target.value)}
              placeholder={campanha.nome}
              ref={campo}
              autoComplete="off"
              spellCheck={false}
              aria-label="Nome da campanha"
            />
          </label>
          {erro && <p className="erro">{erro}</p>}
          <div className={styles.botoes}>
            <button type="button" onClick={onFechar}>Cancelar</button>
            <button type="submit" className={styles.perigo} disabled={!confere || apagando}>
              {apagando ? 'Excluindo…' : 'Excluir para sempre'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
