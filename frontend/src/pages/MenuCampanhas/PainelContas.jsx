import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import ExcluirCampanha from '../../components/ExcluirCampanha/ExcluirCampanha';
import BackupDrive from '../../backup/BackupDrive';
import Central from './Central';
import styles from './PainelContas.module.scss';

/**
 * Todas as campanhas do site (só o dono): mestre, jogadores e fichas de cada uma, e Excluir em
 * qualquer uma (mesmo sem participar), pedindo o nome digitado.
 */
function TodasAsCampanhas({ onCampanhaExcluida }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [excluindo, setExcluindo] = useState(null);

  useEffect(() => {
    api.todasAsCampanhas().then(setLista).catch((e) => setErro(e.message));
  }, []);

  if (!lista) return <p className={styles.aviso}>{erro || 'Carregando…'}</p>;

  return (
    <>
      <p className={styles.datas}>{lista.length} campanha{lista.length === 1 ? '' : 's'} no site. Excluir apaga tudo dela, para todos, sem volta.</p>
      {erro && <p className="erro">{erro}</p>}
      <ul className={styles.lista}>
        {lista.map((c) => (
          <li key={c.id} className={styles.campanha} style={{ '--cor': c.cor || undefined }}>
            <div className={styles.info}>
              <p className={styles.nome}><b>{c.nome}</b>{c.sistema && <span className={styles.datas}>{c.sistema}</span>}</p>
              <p className={styles.datas}>
                Mestre: {c.mestre ?? 'sem mestre'} · {c.jogadores} jogador{c.jogadores === 1 ? '' : 'es'}
              </p>
              <p className={styles.datas}>
                Fichas: {c.agentes} agente{c.agentes === 1 ? '' : 's'} · {c.npcs} NPC{c.npcs === 1 ? '' : 's'} · {c.monstros} monstro{c.monstros === 1 ? '' : 's'}
              </p>
            </div>
            <button type="button" className={`${styles.acao} ${styles.perigo}`} onClick={() => setExcluindo(c)}>🗑 Excluir</button>
          </li>
        ))}
      </ul>
      <ExcluirCampanha
        campanha={excluindo}
        aberto={Boolean(excluindo)}
        onFechar={() => setExcluindo(null)}
        excluir={(id) => api.excluirQualquerCampanha(id)}
        onExcluida={(c) => {
          setExcluindo(null);
          setLista((l) => l.filter((x) => x.id !== c.id));
          onCampanhaExcluida?.(c);
        }}
      />
    </>
  );
}

// O banco guarda a hora em UTC ("2026-11-25 14:03:00")
function quando(texto, comHora = false) {
  if (!texto) return 'nunca';
  const data = new Date(`${texto.replace(' ', 'T')}Z`);
  return data.toLocaleString('pt-BR', comHora
    ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Tela de Contas (só o dono do site): vagas, aprovar contas novas, remover e tirar de campanha */
export default function PainelContas({ meuId, onCampanhaExcluida, onPedidoAtendido, abaInicial = 'contas', onCentralMudou }) {
  const [aba, setAba] = useState(abaInicial);   // 'contas' | 'campanhas' | 'central'
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [confirmando, setConfirmando] = useState(null);   // id da conta a remover
  const [provisoria, setProvisoria] = useState(null);     // { id, senha } gerada agora (só aparece uma vez)
  const [codigoNovo, setCodigoNovo] = useState(null);     // { id, nome, codigo } gerado agora (só aparece uma vez)
  const [nomeNovo, setNomeNovo] = useState('');           // conta nova só com código
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(
    () => api.listarContas().then(setDados).catch((e) => setErro(e.message)),
    [],
  );
  useEffect(() => { carregar(); }, [carregar]);

  async function executar(acao) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      setConfirmando(null);
      await carregar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  }

  const gerarCodigo = (id, nome) => executar(async () => {
    setCodigoNovo(await api.gerarCodigo(id, nome));
    setNomeNovo('');
    onPedidoAtendido?.();
  });

  function codigoDaConta(c) {
    const { codigo } = c;
    const dias = codigo ? Math.ceil((codigo.vence - Date.now()) / 86_400_000) : 0;
    return (
      <div className={styles.codigoDeAcesso}>
        {codigoNovo?.id === c.id && (
          <p className={styles.provisoria} role="status">
            Código: <code>{codigoNovo.codigo}</code> · nome para entrar: <b>{codigoNovo.nome}</b>. Anote agora, ele não aparece de novo.
          </p>
        )}
        {codigo ? (
          <>
            <p className={codigo.travado || dias <= 0 ? styles.pedido : styles.datas}>
              🎮 Entra como “{codigo.nome}” · {dias <= 0 ? 'código vencido' : `vence em ${dias} dia${dias === 1 ? '' : 's'}`}
              {codigo.travado && ' · travado por muitos erros'}
            </p>
            <div className={styles.botoesCodigo}>
              <button type="button" className={styles.acao} disabled={ocupado} onClick={() => executar(() => api.renovarCodigo(c.id))}>Renovar por 30 dias</button>
              <button type="button" className={styles.acao} disabled={ocupado} onClick={() => gerarCodigo(c.id)}>Novo código</button>
              <button type="button" className={styles.acao} disabled={ocupado} onClick={() => executar(async () => { await api.cancelarCodigo(c.id); setCodigoNovo(null); })}>Cancelar código</button>
            </div>
          </>
        ) : (
          !c.bloqueado && (
            <button type="button" className={styles.linkSenha} disabled={ocupado} onClick={() => gerarCodigo(c.id)}>
              Gerar código de acesso
            </button>
          )
        )}
      </div>
    );
  }

  if (!dados) return <p className={styles.aviso}>{erro || 'Carregando…'}</p>;

  const google = dados.contas.filter((c) => !c.teste);
  const teste = dados.contas.filter((c) => c.teste);
  const cheio = dados.usadas >= dados.limite;

  function cartao(c) {
    const voce = c.id === meuId;
    return (
      <li key={c.id} className={`${styles.conta} ${c.bloqueado ? styles.bloqueada : ''}`}>
        <span className={styles.avatar}>
          {c.foto ? <img src={c.foto} alt="" referrerPolicy="no-referrer" /> : c.nome.charAt(0)}
        </span>

        <div className={styles.info}>
          <p className={styles.nome}>
            <b>{c.nome}</b>
            {voce && <span className={styles.selo}>Você</span>}
            {c.bloqueado ? <span className={`${styles.selo} ${styles.seloBloq}`}>Bloqueada</span> : null}
            {c.aprovado === 0 && <span className={`${styles.selo} ${styles.seloBloq}`}>Aguardando aprovação</span>}
          </p>
          {(c.email || c.entra) && <p className={styles.email}>{c.email}{c.entra && <span>{c.email && ' · '}entra com {c.entra}</span>}</p>}
          {c.pedido_senha && provisoria?.id !== c.id && (
            <p className={styles.pedido}>🔑 Esqueceu a senha e pediu uma nova em {quando(c.pedido_senha, true)}</p>
          )}
          {/* Senha esquecida: uma provisória, que o dono passa para a pessoa */}
          {c.entra?.includes('senha') && !voce && (
            provisoria?.id === c.id ? (
              <p className={styles.provisoria}>
                Senha provisória: <code>{provisoria.senha}</code> · passe para {c.nome} e peça para trocar em Minha conta.
              </p>
            ) : (
              <button
                type="button"
                className={c.pedido_senha ? `${styles.acao} ${styles.atender}` : styles.linkSenha}
                disabled={ocupado}
                onClick={() => executar(async () => {
                  const { senha } = await api.senhaProvisoria(c.id);
                  setProvisoria({ id: c.id, senha });
                  onPedidoAtendido?.();
                })}
              >
                Gerar senha provisória
              </button>
            )
          )}
          {!voce && !c.teste && codigoDaConta(c)}
          <p className={styles.datas}>
            Cadastro {quando(c.criado_em)} · Último acesso {quando(c.ultimo_acesso, true)}
          </p>

          {c.campanhas.length > 0 ? (
            <ul className={styles.campanhas}>
              {c.campanhas.map((camp) => (
                <li key={camp.id} className={camp.papel === 'mestre' ? styles.mestre : ''}>
                  <span>{camp.nome}</span>
                  <small>{camp.papel === 'mestre' ? 'mestre' : 'jogador'}</small>
                  {camp.papel === 'jogador' && (
                    <button
                      type="button"
                      disabled={ocupado}
                      title={`Tirar ${c.nome} de ${camp.nome} (o agente fica com o mestre)`}
                      aria-label={`Tirar de ${camp.nome}`}
                      onClick={() => executar(() => api.tirarDaCampanha(c.id, camp.id))}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            !c.bloqueado && <p className={styles.datas}>Sem campanha</p>
          )}

          {confirmando === c.id && (
            <div className={styles.confirmar}>
              <p>
                Remover {c.nome}? A conta é apagada de vez, junto com os agentes dela, e a vaga fica livre. Se voltar, será uma conta nova e vai esperar a sua aprovação.
              </p>
              <div>
                <button type="button" className={styles.perigo} disabled={ocupado} onClick={() => executar(() => api.removerConta(c.id))}>
                  Remover
                </button>
                <button type="button" disabled={ocupado} onClick={() => setConfirmando(null)}>Cancelar</button>
              </div>
            </div>
          )}
        </div>

        {!voce && confirmando !== c.id && c.aprovado === 0 && (
          <button type="button" className={styles.acao} disabled={ocupado} onClick={() => executar(async () => { await api.aprovarConta(c.id); onPedidoAtendido?.(); })}>
            Aprovar
          </button>
        )}
        {!voce && confirmando !== c.id && (
          c.bloqueado ? (
            <button
              type="button"
              className={styles.acao}
              disabled={ocupado || (cheio && !c.teste)}
              title={cheio && !c.teste ? 'Todas as vagas estão ocupadas' : undefined}
              onClick={() => executar(() => api.desbloquearConta(c.id))}
            >
              Desbloquear
            </button>
          ) : (
            <button type="button" className={styles.acao} disabled={ocupado} onClick={() => setConfirmando(c.id)}>
              Remover
            </button>
          )
        )}
      </li>
    );
  }

  const abas = (
    <div className={styles.abas} role="tablist" aria-label="Contas, campanhas ou central">
      <button type="button" role="tab" aria-selected={aba === 'contas'} onClick={() => setAba('contas')}>Contas</button>
      <button type="button" role="tab" aria-selected={aba === 'campanhas'} onClick={() => setAba('campanhas')}>Campanhas</button>
      <button type="button" role="tab" aria-selected={aba === 'central'} onClick={() => setAba('central')}>Central</button>
    </div>
  );

  if (aba === 'central') {
    return (
      <div className={styles.painel}>
        {abas}
        <Central onMudou={onCentralMudou} />
      </div>
    );
  }

  if (aba === 'campanhas') {
    return (
      <div className={styles.painel}>
        {abas}
        <TodasAsCampanhas onCampanhaExcluida={(c) => { onCampanhaExcluida?.(c); carregar(); }} />
      </div>
    );
  }

  const pedidos = dados.contas.filter((c) => c.pedido_senha).length;

  return (
    <div className={styles.painel}>
      {abas}
      <BackupDrive comRestaurar />
      {pedidos > 0 && (
        <p className={styles.avisoPedidos}>
          🔑 {pedidos} {pedidos === 1 ? 'pessoa esqueceu a senha' : 'pessoas esqueceram a senha'}: gere uma senha provisória
          e passe para {pedidos === 1 ? 'ela' : 'elas'} (as contas estão no topo da lista).
        </p>
      )}
      <div className={styles.vagas}>
        <p>
          <b>{dados.usadas}</b> de {dados.limite} vagas ocupadas
          {cheio && <span> · ninguém novo consegue entrar</span>}
        </p>
        <div className={styles.barra} role="presentation">
          <span style={{ width: `${Math.min(100, (dados.usadas / dados.limite) * 100)}%` }} />
        </div>
      </div>

      {/* Conta nova para quem não consegue usar o Google */}
      <form className={styles.novoCodigo} onSubmit={(e) => { e.preventDefault(); if (nomeNovo.trim()) gerarCodigo(null, nomeNovo.trim()); }}>
        <input value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} maxLength={40} placeholder="Nome de quem vai entrar" aria-label="Nome de quem vai entrar com código" />
        <button type="submit" className={styles.acao} disabled={ocupado || cheio || nomeNovo.trim().length < 2}>Gerar código de acesso</button>
      </form>

      {erro && <p className="erro">{erro}</p>}

      <ul className={styles.lista}>{google.map(cartao)}</ul>

      {teste.length > 0 && (
        <details className={styles.teste}>
          <summary>Contas de teste do PC ({teste.length}) · não ocupam vaga</summary>
          <ul className={styles.lista}>{teste.map(cartao)}</ul>
        </details>
      )}
    </div>
  );
}
