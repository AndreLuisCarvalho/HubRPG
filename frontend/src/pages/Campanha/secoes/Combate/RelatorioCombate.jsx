import { useEffect, useState } from 'react';
import { api } from '../../../../services/api';
import { destaquesDo, duracao, resumirMomentos, textoDaQueda } from './relatorio';
import styles from './Relatorio.module.scss';

/**
 * Relatório de missão (folha de dossiê). Na tela larga, em duas colunas: à esquerda o resumo
 * (título, carimbo, saldo e destaques), à direita os detalhes (agentes, ameaças e momentos).
 * No celular, em 3 abas fixas embaixo (Resumo · Luta · Momentos), e as tabelas viram cartões.
 * "relatorio" já vem filtrado para quem está vendo (relatorioPara). compacto: dentro da sessão
 * (uma coluna só).
 */
export default function RelatorioCombate({ relatorio, mestre, nome, sessao, compacto = false, novoEspolio = null, onTirarEspolio = null, campanhaId = null, combateId = null }) {
  const espolio = relatorio.espolio ?? [];
  const [aba, setAba] = useState('resumo');
  const agentes = relatorio.participantes.filter((p) => p.lado === 'agentes');
  const ameacas = relatorio.participantes.filter((p) => p.lado === 'ameacas');
  const derrotadas = ameacas.filter((p) => p.situacao === 'Derrotado').length;
  const dePe = agentes.filter((p) => !['Morrendo', 'Morto', 'Insano', 'Enlouquecendo'].includes(p.situacao)).length;
  const destaques = destaquesDo(relatorio);
  const tempo = duracao(relatorio);
  const momentos = resumirMomentos(relatorio.momentos);

  // Assinatura do carimbo "Confidencial": o nome do mestre da campanha
  const [assinatura, setAssinatura] = useState('');
  useEffect(() => {
    if (!campanhaId || compacto) return undefined;
    let vivo = true;
    api.listarMembros(campanhaId)
      .then((m) => { if (vivo) setAssinatura(m.find((x) => x.papel === 'mestre')?.nome ?? ''); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [campanhaId, compacto]);
  const referencia = combateId ? `OP-${String(combateId).padStart(3, '0')}` : 'OP';

  // Jogadores não veem o dano causado em números (contaria as resistências das ameaças)
  const valorDestaque = (d) => {
    if (d.campo === 'danoCausado') return mestre ? `${d.p.danoCausado} de dano` : 'quem mais feriu';
    if (d.campo === 'danoSofrido') return `${d.p.danoSofrido} de dano`;
    return `${d.p.criticos} crítico${d.p.criticos > 1 ? 's' : ''}`;
  };

  return (
    <article className={`${styles.relatorio} ${compacto ? styles.compacto : ''}`} data-aba={aba} aria-label={`Relatório de missão: ${nome}`}>
      {/* Resumo */}
      <div className={styles.resumo} data-parte="resumo">
        <header className={styles.cabeca}>
          <span className={styles.sobre}>Relatório de missão</span>
          <h2>{nome}</h2>
          <p>
            {[
              sessao ? `Sessão ${sessao.numero}${sessao.titulo ? ` · ${sessao.titulo}` : ''}` : null,
              `${relatorio.rodadas} rodada${relatorio.rodadas === 1 ? '' : 's'}`,
              tempo,
            ].filter(Boolean).join(' · ')}
          </p>
          <span
            className={styles.carimbo}
            data-vitoria={relatorio.vitoria ? true : undefined}
            data-derrota={relatorio.derrota ? true : undefined}
            aria-hidden="true"
          >
            {relatorio.vitoria ?? relatorio.derrota ?? 'Encerrado'}
          </span>
        </header>

        {relatorio.derrota && relatorio.caidos?.length > 0 && (
          <section>
            <h3>Agentes perdidos</h3>
            <ul className={styles.perdidos}>
              {relatorio.caidos.map((c) => (
                <li key={c.id}><b>{c.nome}</b> {textoDaQueda(c, mestre)}</li>
              ))}
            </ul>
          </section>
        )}

        <div className={styles.saldo}>
          <div><b>{relatorio.rodadas}</b><span>Rodadas</span></div>
          <div><b>{derrotadas}<small>/{ameacas.length}</small></b><span>Ameaças derrotadas</span></div>
          <div><b>{dePe}<small>/{agentes.length}</small></b><span>Agentes de pé</span></div>
        </div>

        {destaques.length > 0 && (
          <div className={styles.destaques}>
            {destaques.map((d) => (
              <div key={d.rotulo}>
                <span>{d.rotulo}</span>
                <b>{d.p.nome}</b>
                <small>{valorDestaque(d)}</small>
              </div>
            ))}
          </div>
        )}

        {/* Espólio: os itens que os agentes ganharam (o mestre entrega aqui; vão para a ficha) */}
        {(espolio.length > 0 || novoEspolio) && (
          <section className={styles.espolio}>
            <h3>Itens ganhos</h3>
            {espolio.length > 0 ? (
              <ul>
                {espolio.map((e) => (
                  <li key={e.id}>
                    <span aria-hidden="true">◆</span>
                    <b>{e.nome}</b>
                    <small>com {e.agente || 'um agente'}</small>
                    {onTirarEspolio && (
                      <button type="button" onClick={() => onTirarEspolio(e)} aria-label={`Tirar ${e.nome} do relatório`} title="Tirar do relatório (o item continua com o agente)">✕</button>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className={styles.semEspolio}>Nenhum item ganho ainda.</p>}
            {novoEspolio}
          </section>
        )}

        {/* Carimbo de confidencial (enfeite da folha) */}
        <div className={styles.confidencial} aria-hidden="true">
          <small>Ref: {referencia}</small>
          <b>Confidencial</b>
          {assinatura && <i>{assinatura}</i>}
        </div>
      </div>

      {/* Detalhes */}
      <div className={styles.detalhes}>
        {agentes.length > 0 && (
          <section data-parte="luta">
            <h3>Agentes</h3>
            {/* Celular: um cartão por agente (a tabela some) */}
            <ul className={styles.cartoes}>
              {agentes.map((p) => (
                <li key={p.id}>
                  <header><b>{p.nome}</b><em data-situacao={p.situacao}>{p.situacao}</em></header>
                  <dl>
                    <div><dt>Acertos</dt><dd>{p.acertos}<small>/{p.acertos + p.erros}</small></dd></div>
                    <div><dt>Críticos</dt><dd>{p.criticos}</dd></div>
                    {mestre && <div><dt>Dano causado</dt><dd>{p.danoCausado}</dd></div>}
                    <div><dt>Dano sofrido</dt><dd>{p.danoSofrido}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
            <div className={styles.rolavel}>
            <table className={styles.tabela}>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Situação</th>
                  <th>Acertos</th>
                  <th>Críticos</th>
                  {mestre && <th>Dano causado</th>}
                  <th>Dano sofrido</th>
                </tr>
              </thead>
              <tbody>
                {agentes.map((p) => (
                  <tr key={p.id}>
                    <td>{p.nome}</td>
                    <td data-situacao={p.situacao}>{p.situacao}</td>
                    <td>{p.acertos}<small>/{p.acertos + p.erros}</small></td>
                    <td>{p.criticos}</td>
                    {mestre && <td>{p.danoCausado}</td>}
                    <td>{p.danoSofrido}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>
        )}

        {/* Ameaças: a mesma tabela dos agentes (derrotadas riscadas) */}
        {ameacas.length > 0 && (
          <section data-parte="luta">
            <h3>Ameaças</h3>
            <ul className={styles.cartoes}>
              {ameacas.map((p) => (
                <li key={p.id} data-derrotado={p.situacao === 'Derrotado' || undefined}>
                  <header><b>{p.nome}{mestre && p.oculto ? ' (oculto)' : ''}</b><em data-situacao={p.situacao}>{p.situacao}</em></header>
                  <dl>
                    {mestre && <div><dt>PV</dt><dd>{p.pv ? <>{p.pv.atual}<small>/{p.pv.maximo}</small></> : '—'}</dd></div>}
                    <div><dt>Acertos</dt><dd>{p.acertos}<small>/{p.acertos + p.erros}</small></dd></div>
                    {mestre && <div><dt>Dano sofrido</dt><dd>{p.danoSofrido}</dd></div>}
                  </dl>
                </li>
              ))}
            </ul>
            <div className={styles.rolavel}>
            <table className={styles.tabela}>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Situação</th>
                  {mestre && <th>PV</th>}
                  <th>Acertos</th>
                  {mestre && <th>Dano sofrido</th>}
                </tr>
              </thead>
              <tbody>
                {ameacas.map((p) => (
                  <tr key={p.id} data-derrotado={p.situacao === 'Derrotado' || undefined}>
                    <td>{p.nome}{mestre && p.oculto ? ' (oculto)' : ''}</td>
                    <td data-situacao={p.situacao}>{p.situacao}</td>
                    {mestre && <td>{p.pv ? <>{p.pv.atual}<small>/{p.pv.maximo}</small></> : '—'}</td>}
                    <td>{p.acertos}<small>/{p.acertos + p.erros}</small></td>
                    {mestre && <td>{p.danoSofrido}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>
        )}

        {momentos.length > 0 && (
          <section className={styles.secMomentos} data-parte="momentos">
            <h3>Momentos marcantes</h3>
            <div className={styles.linha}>
              <ol className={styles.momentos}>
                {momentos.map((m) => (
                  <li key={m.id} data-tom={m.carimbo}>
                    <small>{m.rodadas}</small>
                    <i aria-hidden="true" />
                    <span>{m.texto}</span>
                  </li>
                ))}
              </ol>
              <span className={styles.selo} aria-hidden="true">Registro de combate<br />concluído</span>

            </div>
          </section>
        )}

        <span className={styles.concluido} aria-hidden="true">Concluído</span>
      </div>

      {/* Enfeites da folha: mancha de café e clipe */}
      <span className={styles.cafe} aria-hidden="true" />
      <svg className={styles.clipe} viewBox="0 0 40 90" aria-hidden="true">
        <path d="M14 70V24a9 9 0 0 1 18 0v46a14 14 0 0 1-28 0V30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>

      {/* Celular: as abas, fixas embaixo (no PC ficam escondidas e tudo aparece junto) */}
      <nav className={styles.abas} role="tablist" aria-label="Partes do relatório">
        {[
          { id: 'resumo', rotulo: 'Resumo', icone: '◈' },
          (agentes.length + ameacas.length > 0) && { id: 'luta', rotulo: 'Luta', icone: '⚔' },
          momentos.length > 0 && { id: 'momentos', rotulo: 'Momentos', icone: '☰' },
        ].filter(Boolean).map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} onClick={() => setAba(a.id)}>
            <span aria-hidden="true">{a.icone}</span>
            {a.rotulo}
          </button>
        ))}
      </nav>
    </article>
  );
}
