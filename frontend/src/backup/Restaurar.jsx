import { useState } from 'react';
import { listarCopias } from './backup';
import { abrirCopia, campanhasDa, restaurarCampanha } from './restauracao';

const quando = (nome) => {
  const [, a, m, d, h, min] = nome.match(/(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)/) ?? [];
  // O nome do arquivo guarda a hora em UTC: aqui vai a hora de quem está vendo
  return a ? new Date(Date.UTC(a, m - 1, d, h, min)).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : nome;
};

/** Restaurar uma campanha de uma cópia: escolhe a cópia, depois a campanha */
export default function Restaurar({ pedirAcesso, meuId }) {
  const [token, setToken] = useState(null);
  const [copias, setCopias] = useState(null);
  const [copia, setCopia] = useState(null);
  const [feita, setFeita] = useState(null);
  const [situacao, setSituacao] = useState('');
  const [erro, setErro] = useState('');

  async function executar(mensagem, acao) {
    setErro('');
    setSituacao(mensagem);
    try {
      await acao();
      setSituacao('');
    } catch (e) {
      setSituacao('');
      setErro(e.message);
    }
  }

  const abrir = () => {
    // Chamado direto no clique, senão o navegador bloqueia a janela do Google
    const acesso = pedirAcesso();
    executar('Procurando as cópias…', async () => {
      const t = await acesso;
      setToken(t);
      setCopia(null);
      setFeita(null);
      setCopias(await listarCopias(t));
    });
  };

  const escolherCopia = (id) => executar('Baixando a cópia…', async () => setCopia(await abrirCopia(token, id)));

  const restaurar = (c) => executar('Restaurando…', async () => {
    setFeita(await restaurarCampanha(copia, c.id, meuId, setSituacao));
    setCopia(null);
    setCopias(null);
  });

  const ocupado = Boolean(situacao);

  return (
    <>
      <button type="button" disabled={!pedirAcesso || ocupado} onClick={abrir}>Restaurar uma campanha</button>
      {situacao && <p aria-live="polite">{situacao} Não feche esta tela.</p>}
      {erro && <p role="alert" data-erro="">{erro}</p>}

      {!ocupado && copias && !copia && (
        <div data-lista="">
          <p>{copias.length ? 'De qual cópia?' : 'Ainda não há cópias no Drive.'}</p>
          {copias.map((c) => (
            <button key={c.id} type="button" onClick={() => escolherCopia(c.id)}>{quando(c.name)}</button>
          ))}
        </div>
      )}

      {!ocupado && copia && (
        <div data-lista="">
          <p>Qual campanha? Ela volta como uma campanha nova, com os mesmos jogadores; nada do que existe é apagado.</p>
          {campanhasDa(copia).map((c) => (
            <button key={c.id} type="button" onClick={() => restaurar(c)}>{c.nome}</button>
          ))}
        </div>
      )}

      {feita && (
        <div data-lista="">
          <p>“{feita.nome}” foi criada.</p>
          <button type="button" onClick={() => window.location.reload()}>Recarregar para ver</button>
        </div>
      )}
    </>
  );
}
