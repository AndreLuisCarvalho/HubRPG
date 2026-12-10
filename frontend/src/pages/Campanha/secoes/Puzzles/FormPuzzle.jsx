import { useState } from 'react';
import Contador from '../../../../components/Contador/Contador';
import { reduzirDocumento } from '../../../../services/imagem';
import { MODOS, TIPOS } from './puzzle';
import styles from './Puzzles.module.scss';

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
export default function FormPuzzle({ inicial, onSalvar, onCancelar }) {
  const [nome, setNome] = useState(inicial.nome);
  const [dados, setDados] = useState(inicial.dados);
  const [variacoes, setVariacoes] = useState((inicial.dados.variacoes ?? []).join('\n'));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (campo, valor) => setDados((d) => ({ ...d, [campo]: valor }));
  const neg = dados.negativo ?? {};
  const mudarNeg = (campo, valor) => setDados((d) => ({ ...d, negativo: { ...d.negativo, [campo]: valor } }));
  const temNegativo = neg.quando && neg.quando !== 'nunca';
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

  async function salvar(e) {
    e.preventDefault();
    if (!nome.trim()) return setErro('Dê um nome ao puzzle');
    if (!dados.resposta?.trim()) return setErro('Escreva a resposta certa');
    setErro('');
    setSalvando(true);
    try {
      await onSalvar({
        ...inicial,
        nome: nome.trim(),
        dados: { ...dados, variacoes: variacoes.split(/\n|;/).map((v) => v.trim()).filter(Boolean) },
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
          onMudar={(v) => mudar('tipo', v)}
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
