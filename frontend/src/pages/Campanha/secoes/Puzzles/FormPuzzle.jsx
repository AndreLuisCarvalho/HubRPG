import { useState } from 'react';
import Contador from '../../../../components/Contador/Contador';
import { reduzirDocumento, reduzirImagem } from '../../../../services/imagem';
import {
  CADEADO_NOVO, cadeadoParaTexto, CONJUNTOS, MODOS, RELOGIO_NOVO, RELOGIO_ZERADO, relogioParaTexto, rodasDe,
  tamanhoDaRoda, textoParaCadeado, textoParaRelogio, TIPOS,
} from './puzzle';
import Cadeado from './Cadeado';
import Relogio from './Relogio';
import FormCifra, { cifraDoFormulario, cifraParaSalvar } from './FormCifra';
import FormDicas from './FormDicas';
import FormLigacoes from './FormLigacoes';
import styles from './Puzzles.module.scss';

const MAX_SIMBOLOS = 12;

// A resposta salva, ajustada ao cadeado como está agora (mudou o nº de rodinhas ou de símbolos)
function posicoesValidas(cadeado, texto) {
  const certas = textoParaCadeado(cadeado, texto);
  if (certas) return certas;
  const tamanho = tamanhoDaRoda(cadeado);
  const antes = String(texto ?? '').split(cadeado.conjunto === 'simbolos' ? '-' : '');
  return Array.from({ length: rodasDe(cadeado) }, (_, i) => {
    const p = cadeado.conjunto === 'letras' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(antes[i]) : Number(antes[i]);
    return Number.isInteger(p) && p >= 0 && p < tamanho ? p : 0;
  });
}

// Botões de escolha única (como os "rádios" do site)
function Escolha({ rotulo, valor, opcoes, onMudar }) {
  return (
    <div className={styles.escolha} role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={valor === o.id}
          disabled={o.desativado}
          title={o.titulo}
          onClick={() => onMudar(o.id)}
        >
          {o.nome}
          {o.selo && <small>{o.selo}</small>}
        </button>
      ))}
    </div>
  );
}

/** Montar ou editar um puzzle (o mestre). Nasce como rascunho: liberar é na mesa. */
export default function FormPuzzle({ campanhaId, inicial, onSalvar, onCancelar }) {
  const [nome, setNome] = useState(inicial.nome);
  const [dados, setDados] = useState(inicial.dados);
  const [variacoes, setVariacoes] = useState((inicial.dados.variacoes ?? []).join('\n'));
  const [cf, setCf] = useState(() => cifraDoFormulario(inicial.dados));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (campo, valor) => setDados((d) => ({ ...d, [campo]: valor }));
  const neg = dados.negativo ?? {};
  const mudarNeg = (campo, valor) => setDados((d) => ({ ...d, negativo: { ...d.negativo, [campo]: valor } }));
  // O tempo acabando também pode disparar o lado negativo
  const negativoNoTempo = Number(dados.tempo?.minutos) > 0 && dados.tempo?.aoAcabar === 'negativo';
  const temNegativo = (neg.quando && neg.quando !== 'nunca') || negativoNoTempo;
  const temEfeito = neg.efeito === 'san' || neg.efeito === 'pv';

  async function escolherImagem(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      mudar('imagem', await reduzirDocumento(arquivo, 1200, 0.82));
    } catch {
      setErro('Não foi possível ler essa imagem');
    }
  }

  // Cadeado e relógio: a resposta é a posição marcada aqui (girando o próprio cadeado/relógio)
  const cadeado = dados.cadeado ?? CADEADO_NOVO;
  const relogio = dados.relogio ?? RELOGIO_NOVO;
  const posCadeado = posicoesValidas(cadeado, dados.resposta);
  const posRelogio = textoParaRelogio(dados.resposta) ?? RELOGIO_ZERADO;
  const mudarCadeado = (campo, valor) => setDados((d) => ({ ...d, cadeado: { ...(d.cadeado ?? CADEADO_NOVO), [campo]: valor } }));
  const simbolos = cadeado.simbolos ?? [];
  const mudarSimbolo = (i, mudancas) => mudarCadeado('simbolos', simbolos.map((s, j) => (j === i ? { ...s, ...mudancas } : s)));

  function trocarTipo(tipo) {
    setDados((d) => ({
      ...d,
      tipo,
      // Cada tipo guarda a resposta de um jeito: ao trocar, começa do zero
      resposta: tipo === d.tipo ? d.resposta : '',
      ...(tipo === 'cadeado' && !d.cadeado && { cadeado: CADEADO_NOVO }),
      ...(tipo === 'relogio' && !d.relogio && { relogio: RELOGIO_NOVO }),
    }));
  }

  async function imagemDoSimbolo(i, e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      mudarSimbolo(i, { imagem: await reduzirImagem(arquivo, 96) });
    } catch {
      setErro('Não foi possível ler essa imagem');
    }
  }

  async function salvar(e) {
    e.preventDefault();
    if (!nome.trim()) return setErro('Dê um nome ao puzzle');
    let resposta = dados.resposta ?? '';
    let cifra = null;
    if (dados.tipo === 'cifra') {
      const pronta = cifraParaSalvar(cf);
      if (pronta.erro) return setErro(pronta.erro);
      cifra = pronta.cifra;
      resposta = cf.mensagem.trim();
    } else if (dados.tipo === 'cadeado') {
      if (cadeado.conjunto === 'simbolos' && simbolos.filter((s) => s.texto?.trim() || s.imagem).length < 2) {
        return setErro('Crie pelo menos 2 símbolos (com nome ou imagem)');
      }
      resposta = cadeadoParaTexto(cadeado, posCadeado);
    } else if (dados.tipo === 'relogio') {
      // De 5 em 5: a resposta precisa cair num ponto que os jogadores alcançam
      const passo = relogio.passo === 1 ? 1 : 5;
      resposta = relogioParaTexto({ ...posRelogio, m: (Math.round(posRelogio.m / passo) * passo) % 60 });
    } else if (!resposta.trim()) {
      return setErro('Escreva a resposta certa');
    }
    setErro('');
    setSalvando(true);
    try {
      await onSalvar({
        ...inicial,
        nome: nome.trim(),
        dados: {
          ...dados,
          resposta,
          variacoes: dados.tipo === 'senha' ? variacoes.split(/\n|;/).map((v) => v.trim()).filter(Boolean) : [],
          ...(dados.tipo === 'cadeado' && { cadeado: { ...cadeado, simbolos: simbolos.filter((s) => s.texto?.trim() || s.imagem) } }),
          ...(dados.tipo === 'relogio' && { relogio }),
          ...(cifra && { cifra }),
          dicas: (dados.dicas ?? []).filter((d) => d.texto?.trim() || d.imagem).map((d) => ({ ...d, texto: d.texto.trim() })),
          recompensas: (dados.recompensas ?? []).filter((r) => r.id),
        },
      });
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={salvar}>
      <label className={styles.campo}>
        <span>Nome</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: A caixa de música" maxLength={120} autoFocus />
      </label>

      <div className={styles.campo}>
        <span>Tipo</span>
        <Escolha
          rotulo="Tipo de puzzle"
          valor={dados.tipo}
          onMudar={trocarTipo}
          opcoes={TIPOS.map((t) => ({ id: t.id, nome: t.nome, desativado: !t.pronto, selo: t.pronto ? null : 'em breve' }))}
        />
      </div>

      <label className={styles.campo}>
        <span>Enunciado (o que os jogadores leem)</span>
        <textarea rows={4} value={dados.enunciado} onChange={(e) => mudar('enunciado', e.target.value)} placeholder="Ex.: No fundo da caixa, riscado na madeira: “quando ela parou de tocar”." />
      </label>

      <div className={styles.campo}>
        <span>Imagem (opcional)</span>
        <div className={styles.imagemForm}>
          {dados.imagem && <img src={dados.imagem} alt="" />}
          <div className={styles.botoesLinha}>
            <label className={styles.secundario}>
              {dados.imagem ? 'Trocar imagem' : 'Escolher imagem'}
              <input type="file" accept="image/*" onChange={escolherImagem} hidden />
            </label>
            {dados.imagem && <button type="button" className={styles.secundario} onClick={() => mudar('imagem', '')}>Tirar</button>}
          </div>
        </div>
      </div>

      {dados.tipo === 'senha' && (
        <>
          <div className={styles.linha}>
            <label className={styles.campo}>
              <span>Resposta certa</span>
              <input value={dados.resposta} onChange={(e) => mudar('resposta', e.target.value)} placeholder="Ex.: 23:55" />
            </label>
            <label className={styles.campo}>
              <span>Também vale (uma por linha)</span>
              <textarea rows={2} value={variacoes} onChange={(e) => setVariacoes(e.target.value)} placeholder={'2355\nonze e cinquenta e cinco'} />
            </label>
          </div>
          <small className={styles.ajuda}>Maiúsculas, acentos e espaços a mais não contam: “São Lucas” = “sao lucas”.</small>
        </>
      )}

      {dados.tipo === 'cifra' && <FormCifra cf={cf} onMudar={setCf} Escolha={Escolha} onErro={setErro} />}

      {dados.tipo === 'cadeado' && (
        <fieldset className={styles.grupo}>
          <legend>Cadeado</legend>
          <div className={styles.linha}>
            <div className={styles.campo}>
              <span>Rodinhas de</span>
              <Escolha
                rotulo="Rodinhas de"
                valor={cadeado.conjunto}
                onMudar={(v) => mudarCadeado('conjunto', v)}
                opcoes={Object.entries(CONJUNTOS).map(([id, c]) => ({ id, nome: c.nome }))}
              />
            </div>
            <div className={styles.campo}>
              <span>Quantas rodinhas</span>
              <Contador rotulo="Quantas rodinhas" valor={rodasDe(cadeado)} min={3} max={6} onMudar={(v) => mudarCadeado('rodas', v)} />
            </div>
          </div>

          {cadeado.conjunto === 'simbolos' && (
            <div className={styles.campo}>
              <span>Símbolos (a ordem em que giram)</span>
              <ul className={styles.listaSimbolos}>
                {simbolos.map((s, i) => (
                  <li key={i}>
                    <span className={styles.numeroSimbolo}>{i + 1}</span>
                    <label className={styles.miniSimbolo} title="Imagem do símbolo (opcional)">
                      {s.imagem ? <img src={s.imagem} alt="" /> : '+'}
                      <input type="file" accept="image/*" onChange={(e) => imagemDoSimbolo(i, e)} hidden />
                    </label>
                    <input value={s.texto ?? ''} onChange={(e) => mudarSimbolo(i, { texto: e.target.value })} placeholder="Nome (ex.: SANGUE)" maxLength={16} />
                    {s.imagem
                      ? <button type="button" className={`${styles.secundario} ${styles.botaoPequeno}`} onClick={() => mudarSimbolo(i, { imagem: '' })}>Tirar imagem</button>
                      : <span />}
                    <button type="button" className={`${styles.perigo} ${styles.botaoPequeno}`} onClick={() => mudarCadeado('simbolos', simbolos.filter((_, j) => j !== i))} aria-label={`Apagar o símbolo ${i + 1}`}>Apagar</button>
                  </li>
                ))}
              </ul>
              {simbolos.length < MAX_SIMBOLOS && (
                <button type="button" className={styles.secundario} style={{ justifySelf: 'start' }} onClick={() => mudarCadeado('simbolos', [...simbolos, { texto: '', imagem: '' }])}>
                  + Símbolo
                </button>
              )}
            </div>
          )}

          {(cadeado.conjunto !== 'simbolos' || simbolos.length >= 2) && (
            <div className={styles.campo}>
              <span>Resposta certa: gire o cadeado</span>
              <div className={styles.respostaVisual}>
                <Cadeado cadeado={cadeado} valor={posCadeado} onMudar={(p) => mudar('resposta', cadeadoParaTexto(cadeado, p))} />
              </div>
            </div>
          )}
        </fieldset>
      )}

      {dados.tipo === 'relogio' && (
        <fieldset className={styles.grupo}>
          <legend>Relógio</legend>
          <div className={styles.campo}>
            <span>Os minutos andam</span>
            <Escolha
              rotulo="Os minutos andam"
              valor={relogio.passo === 1 ? 1 : 5}
              onMudar={(v) => mudar('relogio', { ...relogio, passo: v })}
              opcoes={[{ id: 5, nome: 'De 5 em 5' }, { id: 1, nome: 'De 1 em 1' }]}
            />
          </div>
          <div className={styles.campo}>
            <span>Resposta certa: acerte os ponteiros</span>
            <div className={styles.respostaVisual}>
              <Relogio valor={posRelogio} passo={relogio.passo === 1 ? 1 : 5} onMudar={(p) => mudar('resposta', relogioParaTexto(p))} />
            </div>
            <small className={styles.ajuda}>Arraste perto do centro para a hora e na ponta para os minutos.</small>
          </div>
        </fieldset>
      )}

      <div className={styles.linha}>
        <div className={styles.campo}>
          <span>Quem resolve</span>
          <Escolha
            rotulo="Quem resolve"
            valor={dados.modo}
            onMudar={(v) => mudar('modo', v)}
            opcoes={Object.entries(MODOS).map(([id, m]) => ({ id, nome: m.nome, titulo: m.descricao }))}
          />
          <small className={styles.ajuda}>{MODOS[dados.modo]?.descricao}</small>
        </div>
        <div className={styles.campo}>
          <span>Tentativas {dados.modo === 'individual' ? 'de cada um' : 'do grupo'}</span>
          <div className={styles.tentativasForm}>
            <Contador rotulo="Tentativas" valor={Number(dados.limite) || 0} min={0} max={20} onMudar={(v) => mudar('limite', v)} />
            <small className={styles.ajuda}>{Number(dados.limite) ? 'Depois disso trava, até você destravar.' : '0 = sem limite.'}</small>
          </div>
        </div>
      </div>

      <FormDicas dados={dados} onMudar={mudar} Escolha={Escolha} onErro={setErro} />

      <fieldset className={styles.grupo}>
        <legend>Lado negativo</legend>
        <div className={styles.campo}>
          <span>Quando acontece</span>
          <Escolha
            rotulo="Quando acontece"
            valor={neg.quando ?? 'nunca'}
            onMudar={(v) => mudarNeg('quando', v)}
            opcoes={[
              { id: 'nunca', nome: 'Nunca' },
              { id: 'erro', nome: 'A cada erro' },
              { id: 'limite', nome: 'Ao acabar as tentativas', desativado: !Number(dados.limite) },
            ]}
          />
          {negativoNoTempo && <small className={styles.ajuda}>E também quando o tempo acaba (aí o grupo todo sofre).</small>}
        </div>

        {temNegativo && (
          <>
            <div className={styles.linha}>
              <div className={styles.campo}>
                <span>Efeito</span>
                <Escolha
                  rotulo="Efeito"
                  valor={neg.efeito ?? 'nada'}
                  onMudar={(v) => mudarNeg('efeito', v)}
                  opcoes={[{ id: 'nada', nome: 'Só narrativo' }, { id: 'san', nome: 'Perde SAN' }, { id: 'pv', nome: 'Perde PV' }]}
                />
              </div>
              {temEfeito && (
                <div className={styles.campo}>
                  <span>Quanto</span>
                  <Contador rotulo="Quanto perde" valor={Number(neg.quantidade) || 0} min={1} max={99} onMudar={(v) => mudarNeg('quantidade', v)} />
                </div>
              )}
            </div>
            {temEfeito && (
              <div className={styles.campo}>
                <span>Quem sofre</span>
                <Escolha
                  rotulo="Quem sofre"
                  valor={neg.alvo ?? 'quem'}
                  onMudar={(v) => mudarNeg('alvo', v)}
                  opcoes={[{ id: 'quem', nome: 'Quem errou' }, { id: 'grupo', nome: 'O grupo todo' }]}
                />
              </div>
            )}
            <label className={styles.campo}>
              <span>O que acontece (aparece para os jogadores)</span>
              <input value={neg.texto ?? ''} onChange={(e) => mudarNeg('texto', e.target.value)} placeholder="Ex.: O cadeado dá um choque que sobe pelo braço." maxLength={300} />
            </label>
          </>
        )}
      </fieldset>

      <FormLigacoes campanhaId={campanhaId} dados={dados} onMudar={mudar} Escolha={Escolha} />

      <label className={styles.campo}>
        <span>Ao resolver (texto que aparece com o carimbo)</span>
        <textarea rows={3} value={dados.textoFinal} onChange={(e) => mudar('textoFinal', e.target.value)} placeholder="Ex.: A tampa se abre. Dentro, uma fita cassete." />
      </label>

      <label className={styles.campo}>
        <span>Nota do mestre (só você vê)</span>
        <textarea rows={2} value={dados.notaMestre} onChange={(e) => mudar('notaMestre', e.target.value)} />
      </label>

      {erro && <p className="erro">{erro}</p>}
      <div className={styles.botoes}>
        <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className={styles.primario} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}
