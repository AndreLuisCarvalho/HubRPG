import { useEffect, useState } from 'react';
import EscolherFoto from '../../../../components/EscolherFoto/EscolherFoto';
import { useConta } from '../../../../conta/conta';
import { api } from '../../../../services/api';
import styles from './Perfis.module.scss';

/**
 * Perfis da mesa: foto, nome e uma descrição curta de cada pessoa da campanha (mestre e jogadores).
 * Cada um edita só o seu: a foto e o nome são os da conta; a descrição é desta campanha.
 */
export default function Perfis({ campanha }) {
  const { usuario, atualizarUsuario } = useConta();
  const [membros, setMembros] = useState(null);
  const [erro, setErro] = useState('');
  const [nome, setNome] = useState(usuario.nome);
  const [descricao, setDescricao] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    api.listarMembros(campanha.id)
      .then((lista) => {
        setMembros(lista);
        setDescricao(lista.find((m) => m.id === usuario.id)?.descricao ?? '');
      })
      .catch((e) => setErro(e.message));
  }, [campanha.id, usuario.id]);

  const trocarNaLista = (parcial) =>
    setMembros((lista) => lista.map((m) => (m.id === usuario.id ? { ...m, ...parcial } : m)));

  async function trocarFoto(foto) {
    try {
      setErro('');
      const { usuario: novo } = await api.salvarPerfil({ foto });
      atualizarUsuario(novo);
      trocarNaLista({ foto: novo.foto });
    } catch (e) {
      setErro(e.message);
    }
  }

  async function salvar() {
    try {
      setErro('');
      setAviso('');
      const limpo = nome.trim();
      if (limpo && limpo !== usuario.nome) {
        const { usuario: novo } = await api.salvarPerfil({ nome: limpo });
        atualizarUsuario(novo);
        trocarNaLista({ nome: novo.nome });
      }
      const salva = await api.salvarDescricao(campanha.id, descricao);
      trocarNaLista({ descricao: salva.descricao });
      setAviso('Perfil salvo.');
    } catch (e) {
      setErro(e.message);
    }
  }

  if (!membros) return <p className={styles.aviso}>{erro || 'Carregando…'}</p>;
  const eu = membros.find((m) => m.id === usuario.id);

  return (
    <section className={styles.perfis}>
      <h1 className={styles.titulo}>Perfis da mesa</h1>
      {erro && <p className="erro">{erro}</p>}

      <div className={styles.grade}>
        {membros.map((m) => (
          <article key={m.id} className={styles.cartao} data-eu={m.id === usuario.id || undefined}>
            {m.id === usuario.id ? (
              <EscolherFoto imagem={m.foto} inicial={m.nome.charAt(0)} onEscolher={trocarFoto} tamanho={84} nome={m.nome} />
            ) : (
              <span className={styles.foto}>
                {m.foto ? <img src={m.foto} alt="" referrerPolicy="no-referrer" /> : m.nome.charAt(0)}
              </span>
            )}
            <div className={styles.texto}>
              {m.id === usuario.id ? (
                <input className={styles.nome} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} aria-label="Seu nome" />
              ) : (
                <b className={styles.nome}>{m.nome}</b>
              )}
              <small className={styles.papel}>{m.papel === 'mestre' ? 'Mestre' : 'Jogador'}</small>
              {m.id === usuario.id ? (
                <textarea
                  className={styles.descricao}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  maxLength={200}
                  rows={3}
                  placeholder="Uma descrição curta sobre você."
                  aria-label="Sua descrição"
                />
              ) : (
                <p className={styles.descricao}>{m.descricao || '—'}</p>
              )}
              {m.id === usuario.id && (
                <div className={styles.acoes}>
                  <button type="button" onClick={salvar}>Salvar</button>
                  {aviso && <span>{aviso}</span>}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      {!eu && <p className={styles.aviso}>Você não está nesta campanha.</p>}
    </section>
  );
}
